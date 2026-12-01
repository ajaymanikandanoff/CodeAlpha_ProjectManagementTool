import React from 'react';
import { KanbanBoardView } from '../components/board/KanbanBoardView';
import { useWorkspace } from '../context/WorkspaceContext';

export function KanbanPage() {
  const { activeWorkspace } = useWorkspace();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display font-bold text-2xl">Kanban Board</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Drag tasks across workflow columns or switch to list view · Real-time sync in{' '}
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {activeWorkspace?.name || 'your workspace'}
          </span>
        </p>
      </div>
      <KanbanBoardView />
    </div>
  );
}
