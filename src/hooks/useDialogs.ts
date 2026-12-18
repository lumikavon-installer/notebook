import { useCallback, useEffect, useState } from "react";
import {
	readAiSidePanelPreference,
	writeAiSidePanelPreference,
} from "../lib/aiSidePanelPreferences";
import type { ViewDefinition } from "../types";
import { transitionWorkspacePanes } from "./transitionWorkspacePanes";

function useDialogVisibility() {
	const [visible, setVisible] = useState(false);
	const open = useCallback(() => setVisible(true), []);
	const close = useCallback(() => setVisible(false), []);
	return [visible, open, close] as const;
}

interface AiChatVisibilityOptions {
	persistAiPanel: boolean;
	restoreAiPanel: boolean;
}

function useAiChatVisibility({ persistAiPanel, restoreAiPanel }: AiChatVisibilityOptions) {
	const [savedOpen] = useState(
		() => persistAiPanel && readAiSidePanelPreference("open") === "true",
	);
	const [requestedOpen, setRequestedOpen] = useState<boolean | null>(null);
	const restoredOpen = restoreAiPanel && savedOpen;
	const showAIChat = requestedOpen ?? restoredOpen;

	useEffect(() => {
		if (persistAiPanel && requestedOpen !== null) {
			writeAiSidePanelPreference("open", requestedOpen);
		}
	}, [persistAiPanel, requestedOpen]);

	const openAIChat = useCallback(
		() => transitionWorkspacePanes("ai", () => setRequestedOpen(true)),
		[],
	);
	const closeAIChat = useCallback(
		() => transitionWorkspacePanes("ai", () => setRequestedOpen(false)),
		[],
	);
	const toggleAIChat = useCallback(
		() => transitionWorkspacePanes("ai", () => setRequestedOpen((open) => !(open ?? restoredOpen))),
		[restoredOpen],
	);
	return { showAIChat, openAIChat, closeAIChat, toggleAIChat };
}

function useCreateViewVisibility() {
	const [showCreateViewDialog, setShowCreateViewDialog] = useState(false);
	const [editingView, setEditingView] = useState<{
		filename: string;
		definition: ViewDefinition;
		rootPath?: string;
	} | null>(null);
	const openCreateView = useCallback(() => {
		setEditingView(null);
		setShowCreateViewDialog(true);
	}, []);
	const closeCreateView = useCallback(() => {
		setShowCreateViewDialog(false);
		setEditingView(null);
	}, []);
	const openEditView = useCallback(
		(filename: string, definition: ViewDefinition, rootPath?: string) => {
			setEditingView({ filename, definition, rootPath });
			setShowCreateViewDialog(true);
		},
		[],
	);
	return {
		showCreateViewDialog,
		openCreateView,
		closeCreateView,
		editingView,
		openEditView,
	};
}

export function useDialogs(aiChatOptions: AiChatVisibilityOptions) {
	const [showCreateTypeDialog, openCreateType, closeCreateType] =
		useDialogVisibility();
	const [showQuickOpen, openQuickOpen, closeQuickOpen] = useDialogVisibility();
	const [showCommandPalette, openCommandPalette, closeCommandPalette] =
		useDialogVisibility();
	const [showSettings, openSettings, closeSettings] = useDialogVisibility();
	const [showCloneVault, openCloneVault, closeCloneVault] =
		useDialogVisibility();
	const [showSearch, openSearch, closeSearch] = useDialogVisibility();
	const [showConflictResolver, openConflictResolver, closeConflictResolver] =
		useDialogVisibility();
	const aiChat = useAiChatVisibility(aiChatOptions);
	const view = useCreateViewVisibility();

	return {
		showCreateTypeDialog,
		openCreateType,
		closeCreateType,
		showQuickOpen,
		openQuickOpen,
		closeQuickOpen,
		showCommandPalette,
		openCommandPalette,
		closeCommandPalette,
		showSettings,
		openSettings,
		closeSettings,
		showCloneVault,
		openCloneVault,
		closeCloneVault,
		showSearch,
		openSearch,
		closeSearch,
		showConflictResolver,
		openConflictResolver,
		closeConflictResolver,
		...aiChat,
		...view,
	};
}
