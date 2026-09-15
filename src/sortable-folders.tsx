import { useId, type ReactNode } from "react";
import { closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import type { MediaFolder } from "./api.js";

function SortableFolder({ folder, disabled, children }: { folder: MediaFolder; disabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: folder.id, disabled });
  return <div ref={setNodeRef} className={`media-sortable-folder${isDragging ? " dragging" : ""}`} style={{ transform: CSS.Transform.toString(transform), transition }}>
    <button type="button" ref={setActivatorNodeRef} className="media-folder-drag" {...attributes} {...listeners} disabled={disabled} aria-label={`调整文件夹顺序：${folder.name}`} title={`拖动排序：${folder.name}`}><GripVertical size={16} aria-hidden="true" /></button>
    {children}
  </div>;
}

export function SortableFolders({ folders, disabled, onReorder, children }: {
  folders: MediaFolder[];
  disabled: boolean;
  onReorder?: (folders: MediaFolder[]) => void;
  children: (folder: MediaFolder) => ReactNode;
}) {
  const id = useId();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  if (!onReorder) return <div className="media-folder-list">{folders.map(children)}</div>;
  const folderName = (folderId: string | number) => folders.find((folder) => folder.id === folderId)?.name ?? "";
  return <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} accessibility={{
    screenReaderInstructions: { draggable: "按空格开始调整，使用上下方向键移动，再按空格保存，按 Escape 取消。" },
    announcements: {
      onDragStart: ({ active }) => `开始调整文件夹 ${folderName(active.id)}`,
      onDragOver: ({ over }) => over ? `移动到 ${folderName(over.id)} 的位置` : "已离开文件夹列表",
      onDragEnd: () => "拖动结束",
      onDragCancel: () => "已取消调整",
    },
  }} onDragEnd={({ active, over }) => {
    if (disabled || !over || active.id === over.id) return;
    const from = folders.findIndex((folder) => folder.id === active.id);
    const to = folders.findIndex((folder) => folder.id === over.id);
    if (from >= 0 && to >= 0) onReorder(arrayMove(folders, from, to));
  }}>
    <SortableContext items={folders.map((folder) => folder.id)} strategy={verticalListSortingStrategy}>
      <div className="media-folder-list">{folders.map((folder) => <SortableFolder key={folder.id} folder={folder} disabled={disabled}>{children(folder)}</SortableFolder>)}</div>
    </SortableContext>
  </DndContext>;
}
