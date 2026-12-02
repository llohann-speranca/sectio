import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer, type ReactNodeViewProps } from '@tiptap/react';
import type { ComponentType } from 'react';
import { validate as isUuid } from 'uuid';

/** Empty means the block has not chosen a query. Anything else must be a uuid. */
export function normalizeQueryBlockId(value: unknown): string {
  if (typeof value !== 'string') return '';
  const id = value.trim();
  if (!id) return '';
  return isUuid(id) ? id.toLowerCase() : '';
}

type QueryBlockOptions = {
  view: ComponentType<ReactNodeViewProps> | null;
};

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    leonardoQueryBlock: {
      insertLeonardoQueryBlock: (attributes?: {
        savedQueryId?: string;
      }) => ReturnType;
    };
  }
}

export const LeonardoQueryBlock = Node.create<QueryBlockOptions>({
  name: 'leonardoQueryBlock',
  group: 'block',
  atom: true,
  draggable: true,
  isolating: true,

  addOptions() {
    return { view: null };
  },

  addAttributes() {
    return {
      savedQueryId: {
        default: '',
        rendered: false,
        parseHTML: (element: HTMLElement) =>
          normalizeQueryBlockId(element.getAttribute('data-saved-query-id')),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="leonardo-query-block"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const id = normalizeQueryBlockId(node.attrs.savedQueryId);
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'leonardo-query-block',
        ...(id ? { 'data-saved-query-id': id } : {}),
      }),
    ];
  },

  renderText() {
    return '';
  },

  addCommands() {
    return {
      insertLeonardoQueryBlock:
        (attributes) =>
        ({ commands }) =>
          commands.insertContent(
            this.type.create({
              savedQueryId: normalizeQueryBlockId(attributes?.savedQueryId),
            }),
          ),
    };
  },

  addNodeView() {
    if (!this.options.view) return null;
    return ReactNodeViewRenderer(this.options.view);
  },
});
