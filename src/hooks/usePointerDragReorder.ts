import { useCallback, useEffect, useRef, useState } from 'react';
import type React from 'react';

export type DropPosition = 'before' | 'after';

export interface DropTargetState<T extends string> {
  id: T;
  position: DropPosition;
}

interface UsePointerDragReorderOptions<T extends string> {
  items: readonly T[];
  groupKey: string;
  enabled: boolean;
  axis?: 'vertical' | 'horizontal' | 'grid';
  onReorder: (nextOrder: T[]) => void;
}

export function reorderArray<T extends string>(
  list: readonly T[],
  dragId: T,
  targetId: T,
  position: DropPosition
): T[] {
  if (dragId === targetId) return [...list];
  const filtered = list.filter((item) => item !== dragId);
  const targetIdx = filtered.indexOf(targetId);
  if (targetIdx === -1) return [...list];
  const insertAt = position === 'before' ? targetIdx : targetIdx + 1;
  const next = [...filtered];
  next.splice(insertAt, 0, dragId);
  return next;
}

export function usePointerDragReorder<T extends string>({
  items,
  groupKey,
  enabled,
  axis = 'vertical',
  onReorder,
}: UsePointerDragReorderOptions<T>) {
  const [draggingId, setDraggingId] = useState<T | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dropTarget, setDropTarget] = useState<DropTargetState<T> | null>(null);

  const itemsRef = useRef(items);
  itemsRef.current = items;
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  const sessionRef = useRef<{
    id: T;
    startX: number;
    startY: number;
    activated: boolean;
    drop: DropTargetState<T> | null;
  } | null>(null);
  const justDraggedRef = useRef(false);

  const clearDrag = useCallback(() => {
    sessionRef.current = null;
    setDraggingId(null);
    setDragOffset({ x: 0, y: 0 });
    setDropTarget(null);
  }, []);

  useEffect(() => {
    if (!enabled) clearDrag();
  }, [enabled, clearDrag]);

  const startDrag = useCallback(
    (id: T, e: React.PointerEvent) => {
      if (!enabled) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      sessionRef.current = {
        id,
        startX,
        startY,
        activated: false,
        drop: null,
      };

      const handleMove = (ev: PointerEvent) => {
        const s = sessionRef.current;
        if (!s) return;
        const dx = ev.clientX - s.startX;
        const dy = ev.clientY - s.startY;
        if (!s.activated) {
          if (Math.hypot(dx, dy) < 5) return;
          s.activated = true;
          justDraggedRef.current = true;
          setDraggingId(s.id);
        }

        setDragOffset({ x: dx, y: dy });

        const hits = document.elementsFromPoint(ev.clientX, ev.clientY);
        let found: DropTargetState<T> | null = null;
        for (const el of hits) {
          if (!(el instanceof HTMLElement)) continue;
          const dndEl = el.closest<HTMLElement>(`[data-dnd-group="${groupKey}"]`);
          if (!dndEl) continue;
          const targetId = dndEl.getAttribute('data-dnd-id') as T | null;
          if (!targetId || targetId === s.id) continue;
          const rect = dndEl.getBoundingClientRect();
          let position: DropPosition;
          if (axis === 'horizontal' || axis === 'grid') {
            position = ev.clientX < rect.left + rect.width / 2 ? 'before' : 'after';
          } else {
            position = ev.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
          }
          found = { id: targetId, position };
          break;
        }
        s.drop = found;
        setDropTarget(found);
      };

      const handleUp = () => {
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
        window.removeEventListener('pointercancel', handleUp);

        const s = sessionRef.current;
        if (s?.activated && s.drop) {
          const next = reorderArray(itemsRef.current, s.id, s.drop.id, s.drop.position);
          if (next.join(',') !== itemsRef.current.join(',')) {
            onReorderRef.current(next);
          }
        }
        clearDrag();
        if (justDraggedRef.current) {
          window.setTimeout(() => {
            justDraggedRef.current = false;
          }, 80);
        }
      };

      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
      window.addEventListener('pointercancel', handleUp);
    },
    [enabled, groupKey, axis, clearDrag]
  );

  const getItemProps = (id: T) => {
    const isDragging = draggingId === id;
    const isDropBefore = dropTarget?.id === id && dropTarget.position === 'before';
    const isDropAfter = dropTarget?.id === id && dropTarget.position === 'after';

    return {
      'data-dnd-group': groupKey,
      'data-dnd-id': id,
      'data-dnd-dragging': isDragging ? 'true' : undefined,
      'data-dnd-drop': isDropBefore ? 'before' : isDropAfter ? 'after' : undefined,
      isDragging,
      isDropBefore,
      isDropAfter,
      dragStyle: isDragging
        ? ({
            transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) scale(1.03)`,
            zIndex: 45,
            pointerEvents: 'none',
            position: 'relative',
            transition: 'none',
          } as React.CSSProperties)
        : undefined,
    };
  };

  return {
    draggingId,
    dropTarget,
    justDraggedRef,
    startDrag,
    getItemProps,
  };
}
