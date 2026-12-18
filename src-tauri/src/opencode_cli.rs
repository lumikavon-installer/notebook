use crate::ai_agents::{
    qualified_model_options, AiAgentAvailability, AiAgentModelOption, AiAgentStreamEvent,
    AI_AGENT_MODEL_LIST_TIMEOUT,
};
pub use crate::cli_agent_runtime::AgentStreamRequest;
use std::path::Path;

pub fn check_cli() -> AiAgentAvailability {
    crate::opencode_discovery::check_cli()
}

pub(crate) fn discover_models(vault_path: Option<&Path>) -> Option<Vec<AiAgentModelOption>> {
    let working_dir = match vault_path {
        Some(path) if path.is_dir() => path.to_path_buf(),
        Some(_) => return None,
        None => std::env::current_dir().ok()?,
    };
    let binary = crate::opencode_discovery::find_binary().ok()?;
    let mut command = model_list_command(&binary, &working_dir).ok()?;
    let output =
        crate::cli_agent_runtime::read_agent_model_list(&mut command, AI_AGENT_MODEL_LIST_TIMEOUT)?;
    Some(parse_model_list(&output))
}

fn model_list_command(binary: &Path, working_dir: &Path) -> Result<std::process::Command, String> {
    let mut command = crate::cli_agent_runtime::agent_command(binary)?;
    crate::opencode_config::apply_opencode_shell_env(&mut command, working_dir);
    command.arg("models").current_dir(working_dir);
    Ok(command)
}

fn parse_model_list(output: &str) -> Vec<AiAgentModelOption> {
    qualified_model_options(output.lines().map(|line| line.trim().to_owned()))
}

pub fn run_agent_stream<F>(request: AgentStreamRequest, emit: F) -> Result<String, String>
where
    F: FnMut(AiAgentStreamEvent),
{
    let binary = crate::opencode_discovery::find_binary()?;
    run_agent_stream_with_binary(&binary, request, emit)
}

fn run_agent_stream_with_binary<F>(
    binary: &Path,
    request: AgentStreamRequest,
    emit: F,
) -> Result<String, String>
where
    F: FnMut(AiAgentStreamEvent),
{
    let configured = crate::opencode_config::build_command(binary, &request)?;
    crate::cli_agent_runtime::run_ai_agent_json_stream_with_success_check(
        crate::cli_agent_runtime::JsonLineProcess::new(configured.command, "opencode")
            .with_stdin(configured.stdin_input.as_deref()),
        emit,
        crate::opencode_events::session_id,
        crate::opencode_events::dispatch_event,
        crate::opencode_events::format_error,
        |_| None,
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ai_agents::AiAgentPermissionMode;

    #[test]
    fn model_catalog_command_uses_the_vault_directory() {
        let vault = tempfile::tempdir().unwrap();
        let binary = std::env::current_exe().unwrap();

        let command = model_list_command(&binary, vault.path()).unwrap();

        assert_eq!(command.get_current_dir(), Some(vault.path()));
        assert_eq!(command.get_args().collect::<Vec<_>>(), ["models"]);
    }

    #[test]
    fn model_catalog_preserves_qualified_ids_and_skips_duplicate_or_invalid_lines() {
        let models = parse_model_list(concat!(
            "OpenCode models\r\n",
            "magpie/auto/claude-sonnet-5\r\n",
            "openrouter/meta-llama/llama-3.3-70b-instruct\r\n",
            "openai/gpt-5.2\r\n",
            "magpie/auto/claude-sonnet-5\r\n",
            "https://opencode.ai/docs/models/\r\n",
            "openai/\r\n",
        ));
        assert_eq!(
            models
                .iter()
                .map(|model| (model.id.as_str(), model.label.as_str()))
                .collect::<Vec<_>>(),
            [
                ("magpie/auto/claude-sonnet-5", "magpie/auto/claude-sonnet-5"),
                (
                    "openrouter/meta-llama/llama-3.3-70b-instruct",
                    "openrouter/meta-llama/llama-3.3-70b-instruct",
                ),
                ("openai/gpt-5.2", "openai/gpt-5.2"),
            ]
        );
    }

    #[cfg(unix)]
    fn executable_script(dir: &Path, body: &str) -> std::path::PathBuf {
        use std::os::unix::fs::PermissionsExt;

        let script = dir.join("opencode");
        std::fs::write(&script, format!("#!/bin/sh\n{body}")).unwrap();
        std::fs::set_permissions(&script, std::fs::Permissions::from_mode(0o755)).unwrap();
        script
    }

    fn request(vault_path: String) -> AgentStreamRequest {
        AgentStreamRequest {
            message: "Summarize".into(),
            model: None,
            system_prompt: None,
            vault_path,
            vault_paths: Vec::new(),
            permission_mode: AiAgentPermissionMode::Safe,
        }
    }

    #[cfg(unix)]
    #[test]
    fn run_agent_stream_maps_opencode_json_events() {
        let dir = tempfile::tempdir().unwrap();
        let vault = tempfile::tempdir().unwrap();
        let binary = executable_script(
            dir.path(),
            r#"printf '%s\n' '{"type":"session","sessionID":"open_1"}'
printf '%s\n' '{"type":"message","text":"Done"}'
"#,
        );

        let mut events = Vec::new();
        let session_id = run_agent_stream_with_binary(
            &binary,
            request(vault.path().to_string_lossy().into_owned()),
            |event| events.push(event),
        )
        .unwrap();

        assert_eq!(session_id, "open_1");
        assert!(matches!(
            &events[0],
            AiAgentStreamEvent::Init { session_id } if session_id == "open_1"
        ));
        assert!(matches!(
            &events[1],
            AiAgentStreamEvent::TextDelta { text } if text == "Done"
        ));
        assert!(matches!(events.last(), Some(AiAgentStreamEvent::Done)));
    }

    #[cfg(unix)]
    #[test]
    fn run_agent_stream_reports_opencode_nonzero_exit_errors() {
        let dir = tempfile::tempdir().unwrap();
        let vault = tempfile::tempdir().unwrap();
        let binary = executable_script(
            dir.path(),
            r#"printf '%s\n' '{"type":"session","sessionID":"open_1"}'
printf '%s\n' 'provider login required' >&2
exit 3
"#,
        );

        let mut events = Vec::new();
        let session_id = run_agent_stream_with_binary(
            &binary,
            request(vault.path().to_string_lossy().into_owned()),
            |event| events.push(event),
        )
        .unwrap();

        assert_eq!(session_id, "open_1");
        assert!(events.iter().any(|event| matches!(
            event,
            AiAgentStreamEvent::Error { message } if message.contains("provider configured")
        )));
        assert!(matches!(events.last(), Some(AiAgentStreamEvent::Done)));
    }
}
