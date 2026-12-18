import { folderOpenStep } from "../folderOpenFailure";
import { pickNativeWorkspaceDirectory } from "../nativeWorkspacePicker";
import { prepareNativeWorkspace } from "../prepareNativeWorkspace";
import { requireActiveSync } from "../syncCancellation";
import type { GitHubSession } from "./githubAuth";
import {
	activateManagedGitVault,
	cloneManagedGitVault,
	forgetManagedVault,
	managedGitSelection,
} from "./managedGitStorage";
import type { ManagedGitVault } from "./managedGitVaults";
import {
	activateManagedLocalVault,
	rememberLocalVault,
} from "./managedLocalStorage";
import type { ManagedLocalVault } from "./managedLocalVaults";
import { nativeGitHttp } from "./nativeGitHttp";
import type { GitCloneControl } from "./useGitCloneProgress";
import type { ActiveVault } from "./useManagedVaultCatalog";

export type VaultTask = () => Promise<
	ActiveVault | null | "cancelled" | "unchanged"
>;
type CatalogActionsContext<Result> = {
	active: ActiveVault;
	catalog: { reload: () => Promise<void> };
	perform: (task: VaultTask) => Promise<Result>;
	currentSession: () => Promise<GitHubSession | null>;
	runClone: <T>(task: (control: GitCloneControl) => Promise<T>) => Promise<T>;
	startClone: () => void;
};

export function createMobileVaultCatalogActions<Result>(
	context: CatalogActionsContext<Result>,
) {
	const { active, catalog, perform } = context;
	const openFolder = () => perform(() => openLocalFolder(context));
	const select = (vault: ManagedGitVault) =>
		perform(() => activateGitWithProgress(vault));
	const selectLocal = (vault: ManagedLocalVault) =>
		perform(async () => {
			const selection = await activateManagedLocalVault(vault);
			return { selection: await prepareNativeWorkspace(selection), git: null };
		});
	const forget = (id: string) =>
		perform(async () => {
			const isActive =
				active.git?.id === id ||
				active.selection?.catalogVaultId === id ||
				active.selection?.vaultAlias === id;
			await forgetManagedVault(id);
			await catalog.reload();
			return isActive ? { selection: null, git: null } : "unchanged";
		});
	const clone = async (url: string) => {
		await perform(() =>
			context.runClone((control) => cloneVault(context, url, control)),
		);
	};
	return { openFolder, select, selectLocal, forget, clone };
}

async function openLocalFolder<Result>(context: CatalogActionsContext<Result>) {
	const selection = await folderOpenStep("picker", () =>
		pickNativeWorkspaceDirectory(context.active.selection?.vaultRootUri),
	);
	if (!selection) return "cancelled" as const;
	const vault = await folderOpenStep("catalog", () =>
		rememberLocalVault(selection),
	);
	await folderOpenStep("catalog", () => context.catalog.reload());
	const prepared = await folderOpenStep("prepare", async () =>
		prepareNativeWorkspace(await activateManagedLocalVault(vault)),
	);
	return { selection: prepared, git: null };
}

async function activateGitWithProgress(
	vault: ManagedGitVault,
	onStage?: (stage: string) => void,
): Promise<ActiveVault> {
	onStage?.("selection");
	const selection = await managedGitSelection(vault);
	onStage?.("catalog-activation");
	await activateManagedGitVault(vault.id);
	onStage?.("workspace-preparation");
	return { git: vault, selection: await prepareNativeWorkspace(selection) };
}

async function cloneVault<Result>(
	context: CatalogActionsContext<Result>,
	url: string,
	control: GitCloneControl,
) {
	let stage = "github-session";
	context.startClone();
	try {
		const session = await context.currentSession();
		requireActiveSync(control.signal);
		stage = "repository-clone";
		const vault = await cloneManagedGitVault(
			url,
			nativeGitHttp,
			session?.accessToken,
			control,
		);
		stage = "catalog-reload";
		await context.catalog.reload();
		stage = "vault-activation";
		return await activateGitWithProgress(vault, (nextStage) => {
			stage = nextStage;
		});
	} catch (failure) {
		logCloneFailure(stage, failure);
		if (control.signal.aborted) return "cancelled" as const;
		throw failure;
	}
}

function logCloneFailure(stage: string, failure: unknown) {
	if (typeof __DEV__ !== "undefined" && !__DEV__) return;
	const error = failure instanceof Error ? failure : new Error(typeof failure);
	const code =
		"code" in error && typeof error.code === "string" ? error.code : undefined;
	const message = error.message
		.replace(/https?:\/\/\S+/gu, "[url]")
		.slice(0, 180);
	console.error("[TOL-363] GitHub clone failed", {
		stage,
		name: error.name,
		code,
		message,
	});
}
