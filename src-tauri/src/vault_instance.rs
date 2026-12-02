use std::ffi::{OsStr, OsString};
use std::path::{Path, PathBuf};

const VAULT_INSTANCE_FLAG: &str = "--tolaria-vault-instance";
const VAULT_COLOR_FLAG: &str = "--tolaria-vault-color";

#[derive(Clone, Debug, Eq, PartialEq)]
pub struct VaultInstanceLaunch {
    pub vault_path: PathBuf,
    pub vault_color: Option<String>,
}

fn parse_launch_args<I, S>(args: I) -> Option<VaultInstanceLaunch>
where
    I: IntoIterator<Item = S>,
    S: Into<OsString>,
{
    let args = args.into_iter().map(Into::into).collect::<Vec<_>>();
    let instance_index = args
        .iter()
        .position(|argument| argument == OsStr::new(VAULT_INSTANCE_FLAG))?;
    let vault_path = args.get(instance_index + 1).map(PathBuf::from)?;
    if vault_path.as_os_str().is_empty() {
        return None;
    }

    let vault_color = args
        .iter()
        .position(|argument| argument == OsStr::new(VAULT_COLOR_FLAG))
        .and_then(|index| args.get(index + 1))
        .and_then(|value| value.to_str())
        .and_then(crate::workspace_colors::normalize);

    Some(VaultInstanceLaunch {
        vault_path,
        vault_color,
    })
}

pub fn current_launch() -> Option<VaultInstanceLaunch> {
    parse_launch_args(tauri::Env::default().args_os)
}

pub fn is_separate_vault_instance() -> bool {
    current_launch().is_some()
}

pub fn open_vault_in_new_window(
    _vault_path: &Path,
    _vault_color: Option<&str>,
) -> Result<(), String> {
    Err("Separate vault processes are unavailable in single-instance mode".to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opening_a_second_vault_process_is_rejected() {
        let vault = tempfile::tempdir().unwrap();
        assert!(open_vault_in_new_window(vault.path(), None).is_err());
    }

    #[test]
    fn parses_vault_path_and_supported_color() {
        let launch = parse_launch_args([
            "tolaria",
            VAULT_INSTANCE_FLAG,
            "/Users/luca/Work Vault",
            VAULT_COLOR_FLAG,
            "Red",
        ]);

        assert_eq!(
            launch,
            Some(VaultInstanceLaunch {
                vault_path: PathBuf::from("/Users/luca/Work Vault"),
                vault_color: Some("red".to_string()),
            })
        );
    }

    #[test]
    fn ignores_unknown_colors_and_unrelated_launches() {
        let unsupported = parse_launch_args([
            "tolaria",
            VAULT_INSTANCE_FLAG,
            "/tmp/vault",
            VAULT_COLOR_FLAG,
            "#bad",
        ]);

        assert_eq!(
            unsupported,
            Some(VaultInstanceLaunch {
                vault_path: PathBuf::from("/tmp/vault"),
                vault_color: None,
            })
        );
        assert_eq!(parse_launch_args(["tolaria"]), None);
    }
}
