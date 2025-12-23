import React from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { PanelConfigWithSettings } from '../../types/ptat.types';

interface SortablePanelItemProps {
  panel: PanelConfigWithSettings;
  visibleCount: number;
  totalCount: number;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onToggleVisibility: (visible: boolean) => void;
  onOpenSettings: () => void;
  children?: React.ReactNode;
}

function SortablePanelItem({
  panel,
  visibleCount,
  totalCount,
  isExpanded,
  onToggleExpand,
  onToggleVisibility,
  onOpenSettings,
  children,
}: SortablePanelItemProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: panel.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const hasSubItems = panel.panelNumber === 3 || panel.panelNumber === 4; // Temperature or Frequency

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`border rounded p-2 bg-white ${isDragging ? 'shadow-lg ring-2 ring-blue-400' : ''}`}
    >
      <div className="flex items-center gap-2">
        {/* Drag handle */}
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-gray-400 hover:text-gray-600 px-1"
          title="Drag to reorder"
        >
          ⋮⋮
        </button>

        {/* Visibility checkbox */}
        <input
          type="checkbox"
          checked={visibleCount > 0}
          onChange={(e) => onToggleVisibility(e.target.checked)}
          className="h-4 w-4 rounded border-gray-300 text-blue-600"
        />

        {/* Panel title with expand toggle if applicable */}
        {hasSubItems ? (
          <div
            className="flex-1 flex items-center justify-between cursor-pointer"
            onClick={onToggleExpand}
          >
            <span className="text-sm font-medium">
              {panel.title} ({visibleCount}/{totalCount})
            </span>
            <span className="text-gray-400 text-xs">{isExpanded ? '▼' : '▶'}</span>
          </div>
        ) : (
          <span className="flex-1 text-sm font-medium">{panel.title}</span>
        )}

        {/* Settings button */}
        <button
          onClick={onOpenSettings}
          className="text-gray-400 hover:text-blue-600 px-1"
          title="Panel settings"
        >
          ⚙
        </button>
      </div>

      {/* Expanded content (children) */}
      {isExpanded && children && (
        <div className="mt-2 pt-2 border-t">
          {children}
        </div>
      )}
    </div>
  );
}

interface DraggablePanelListProps {
  panels: PanelConfigWithSettings[];
  onReorder: (reorderedIds: string[]) => void;
  getVisibleCount: (panelId: string) => number;
  getTotalCount: (panelId: string) => number;
  expandedPanels: Set<string>;
  onToggleExpand: (panelId: string) => void;
  onToggleVisibility: (panelId: string, visible: boolean) => void;
  onOpenSettings: (panelId: string) => void;
  renderPanelContent?: (panel: PanelConfigWithSettings) => React.ReactNode;
}

export default function DraggablePanelList({
  panels,
  onReorder,
  getVisibleCount,
  getTotalCount,
  expandedPanels,
  onToggleExpand,
  onToggleVisibility,
  onOpenSettings,
  renderPanelContent,
}: DraggablePanelListProps) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5, // 5px movement required before drag starts
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = panels.findIndex((p) => p.id === active.id);
      const newIndex = panels.findIndex((p) => p.id === over.id);

      const newOrder = arrayMove(panels, oldIndex, newIndex);
      onReorder(newOrder.map((p) => p.id));
    }
  };

  // Sort panels by their current order
  const sortedPanels = [...panels].sort((a, b) => a.settings.order - b.settings.order);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={sortedPanels.map((p) => p.id)}
        strategy={verticalListSortingStrategy}
      >
        <div className="space-y-2">
          {sortedPanels.map((panel) => (
            <SortablePanelItem
              key={panel.id}
              panel={panel}
              visibleCount={getVisibleCount(panel.id)}
              totalCount={getTotalCount(panel.id)}
              isExpanded={expandedPanels.has(panel.id)}
              onToggleExpand={() => onToggleExpand(panel.id)}
              onToggleVisibility={(visible) => onToggleVisibility(panel.id, visible)}
              onOpenSettings={() => onOpenSettings(panel.id)}
            >
              {renderPanelContent?.(panel)}
            </SortablePanelItem>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}
