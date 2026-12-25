import { useEffect } from 'react';
import { start } from './bootstrap';
import { Resizer } from './components/common/Resizer';
import { EditorArea } from './components/editor/EditorArea';
import { ActivityBar } from './components/layout/ActivityBar';
import { StatusBar } from './components/layout/StatusBar';
import { TitleBar } from './components/layout/TitleBar';
import { ContextMenu } from './components/overlay/ContextMenu';
import { Dialog } from './components/overlay/Dialog';
import { Palette } from './components/overlay/Palette';
import { Toasts } from './components/overlay/Toasts';
import { Panel } from './components/panel/Panel';
import { Sidebar } from './components/sidebar/Sidebar';
import { useLayout } from './state/layout';

export function App() {
  useEffect(start, []);
  const sidebarWidth = useLayout((state) => state.sidebarWidth);
  const sidebarVisible = useLayout((state) => state.sidebarVisible);
  const panelHeight = useLayout((state) => state.panelHeight);
  const panelVisible = useLayout((state) => state.panelVisible);

  return (
    <div className="app">
      <TitleBar />
      <div className="workbench">
        <ActivityBar />
        <Sidebar />
        {sidebarVisible && (
          <Resizer
            direction="horizontal"
            sign={1}
            size={sidebarWidth}
            min={190}
            max={() => Math.min(600, window.innerWidth - 400)}
            onResize={(width) => useLayout.setState({ sidebarWidth: width })}
          />
        )}
        <main className="main-column">
          <EditorArea />
          {panelVisible && (
            <Resizer
              direction="vertical"
              sign={-1}
              size={panelHeight}
              min={120}
              max={() => window.innerHeight - 220}
              onResize={(height) => useLayout.setState({ panelHeight: height })}
            />
          )}
          <Panel />
        </main>
      </div>
      <StatusBar />
      <Palette />
      <ContextMenu />
      <Dialog />
      <Toasts />
    </div>
  );
}
