// SPDX-License-Identifier: Apache-2.0
// SPDX-License-Identifier: MIT

use std::{
  cell::RefCell,
  collections::BTreeMap,
  rc::{Rc, Weak},
};
use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2;
use windows::{
  core::BOOL,
  Win32::{
    Foundation::{HWND, LPARAM, WPARAM},
    UI::WindowsAndMessaging::{
      EnumWindows, GetWindowTextW, GetWindowThreadProcessId, IsWindowVisible, PostMessageW,
      WM_CLOSE,
    },
  },
};

type InspectorBindingRef = RefCell<InspectorBinding>;

thread_local! {
  static PENDING_INSPECTORS: RefCell<BTreeMap<u32, Weak<InspectorBindingRef>>> =
    const { RefCell::new(BTreeMap::new()) };
}

struct InspectorBinding {
  before_open: Option<Vec<HWND>>,
  opened_window: Option<HWND>,
}

pub(super) struct DevToolsWindow {
  browser_process: u32,
  binding: Rc<InspectorBindingRef>,
}

impl DevToolsWindow {
  pub(super) fn open(webview: &ICoreWebView2) -> windows::core::Result<Self> {
    let mut browser_process = 0;
    unsafe { webview.BrowserProcessId(&mut browser_process)? };
    let before_open = inspector_windows(browser_process);
    PENDING_INSPECTORS.with_borrow_mut(|pending| {
      if let Some(previous) = pending
        .remove(&browser_process)
        .and_then(|binding| binding.upgrade())
      {
        previous.borrow_mut().finish(&before_open);
      }
      pending.retain(|_, binding| binding.strong_count() != 0);
    });

    unsafe { webview.OpenDevToolsWindow()? };
    let binding = Rc::new(RefCell::new(InspectorBinding {
      before_open: Some(before_open),
      opened_window: None,
    }));
    PENDING_INSPECTORS.with_borrow_mut(|pending| {
      pending.insert(browser_process, Rc::downgrade(&binding));
    });
    Ok(Self {
      browser_process,
      binding,
    })
  }

  pub(super) fn current(&self) -> Option<HWND> {
    self
      .binding
      .borrow_mut()
      .find(&inspector_windows(self.browser_process))
  }

  pub(super) fn close(&self) {
    if let Some(window) = self.current() {
      let _ = unsafe { PostMessageW(Some(window), WM_CLOSE, WPARAM(0), LPARAM(0)) };
    }
  }
}

impl InspectorBinding {
  fn find(&mut self, windows: &[HWND]) -> Option<HWND> {
    if let Some(window) = self.opened_window {
      return windows.contains(&window).then_some(window);
    }

    // WebView2 opens a separate Chromium window and does not expose its handle.
    // Adopt only a new inspector in this browser process, never an existing one.
    let before_open = self.before_open.as_ref()?;
    let mut new_windows = windows
      .iter()
      .copied()
      .filter(|window| !before_open.contains(window));
    let window = new_windows.next()?;
    if new_windows.next().is_some() {
      return None;
    }
    self.opened_window = Some(window);
    self.before_open = None;
    Some(window)
  }

  fn finish(&mut self, windows: &[HWND]) {
    self.find(windows);
    self.before_open = None;
  }
}

fn inspector_windows(browser_process: u32) -> Vec<HWND> {
  struct InspectorSearch {
    browser_process: u32,
    windows: Vec<HWND>,
  }

  unsafe extern "system" fn visit(window: HWND, search: LPARAM) -> BOOL {
    let search = &mut *(search.0 as *mut InspectorSearch);
    let mut owner_process = 0;
    GetWindowThreadProcessId(window, Some(&mut owner_process));
    if owner_process == search.browser_process && IsWindowVisible(window).as_bool() {
      let mut title = [0; 32];
      let copied = GetWindowTextW(window, &mut title) as usize;
      if String::from_utf16_lossy(&title[..copied]).starts_with("DevTools") {
        search.windows.push(window);
      }
    }
    BOOL(1)
  }

  let mut search = InspectorSearch {
    browser_process,
    windows: Vec::new(),
  };
  // EnumWindows invokes the callback synchronously while `search` is borrowed.
  let _ = unsafe {
    EnumWindows(
      Some(visit),
      LPARAM(&mut search as *mut InspectorSearch as isize),
    )
  };
  search.windows
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn finished_binding_cannot_adopt_a_later_inspector() {
    let mut first = InspectorBinding {
      before_open: Some(Vec::new()),
      opened_window: None,
    };
    first.finish(&[]);
    assert_eq!(first.find(&[HWND(1 as _)]), None);
  }
}
