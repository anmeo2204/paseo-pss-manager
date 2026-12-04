import type { PluginClientContext, PluginSidebarItemProps } from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { MainScreen } from "./client/main-screen";

const screenId = "main";
const title = "PSS Manager";

function SidebarItem({ currentScreen, openScreen }: PluginSidebarItemProps) {
  return (
    <SidebarRow
      icon="BookMarked"
      active={currentScreen?.screenId === screenId}
      onPress={() => openScreen({ screenId })}
    />
  );
}

export default function contribute(client: PluginClientContext) {
  const removeScreen = client.addScreen({ id: screenId, title, Component: MainScreen });
  const removeSidebar = client.addSidebarHeaderItem({
    id: screenId,
    title,
    Component: SidebarItem,
  });
  return () => {
    removeSidebar();
    removeScreen();
  };
}
