import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { VaultMenuList } from "./VaultMenuList";

describe("VaultMenuList", () => {
	it.each([
		["Windows", "C:\\Users\\me\\Documents\\My Vault"],
		["POSIX", "/Users/me/Documents/My Vault"],
	])(
		"shows the final folder name for an absolute %s saved label",
		(_platform, path) => {
			const onSelectVault = vi.fn();
			render(
				<VaultMenuList
					canRemove
					defaultPath="/other/vault"
					disableMountToggleForPath={() => false}
					locale="en"
					multiWorkspaceEnabled={false}
					onMountedChange={vi.fn()}
					onRemoveVault={vi.fn()}
					onSelectVault={onSelectVault}
					setVaultPendingRemoval={vi.fn()}
					vaults={[{ label: path, path }]}
				/>,
				{ wrapper: TooltipProvider },
			);

			fireEvent.click(screen.getByRole("button", { name: "My Vault" }));
			expect(onSelectVault).toHaveBeenCalledExactlyOnceWith(path);
			expect(
				screen.getByRole("button", { name: "Remove My Vault from list" }),
			).toBeInTheDocument();
		},
	);
});
