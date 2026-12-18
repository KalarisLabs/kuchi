// The component directory uses Rare UI Rail TOC to track the scrollable sidebar.
// Category headers expand independently; links navigate to the component detail pages.
import { useMemo, useState } from 'react';
import RailToc, { type RailTocItem } from '@/components/ui/rail-toc';

export type SidebarGroup = {
  key: string;
  label: string;
  items: { name: string; title: string }[];
};

const getStartedItems: RailTocItem[] = [
  { id: 'intro', label: 'Introduction', depth: 1, href: '#cmp-title' },
  { id: 'install', label: 'Installation', depth: 1, href: '#setup' },
  { id: 'mcp', label: 'MCP server', depth: 1, href: '/blog/remotion-components-for-ai-agents' },
  { id: 'saved', label: 'Saved', depth: 1, saved: true },
];

export default function ComponentsSidebar({ groups }: { groups: SidebarGroup[] }) {
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(() => new Set());

  const items = useMemo(() => {
    const heading = (key: string, label: string): RailTocItem => ({
      id: `group-${key}`,
      label,
      expanded: !collapsedGroups.has(key),
      onToggle: () => setCollapsedGroups((previous) => {
        const next = new Set(previous);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      }),
    });
    return [
      heading('start', 'Get started'),
      ...(!collapsedGroups.has('start') ? getStartedItems : []),
      ...groups.flatMap((group) => [
        heading(group.key, `${group.label} · ${group.items.length}`),
        ...(!collapsedGroups.has(group.key) ? group.items.map((item) => ({
          id: `component-${item.name}`,
          label: item.title,
          depth: 1,
          href: `/components/${encodeURIComponent(item.name)}`,
        })) : []),
      ]),
    ];
  }, [groups, collapsedGroups]);

  return <RailToc items={items} title="Components navigation" indent={12} />;
}
