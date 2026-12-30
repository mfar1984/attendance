/**
 * The reporting line: who each person reports to, and the tree that makes.
 *
 * `staff.reportsToId` names one manager or nobody. The only rule the database cannot hold by itself
 * is that nobody may end up reporting to themselves, directly or through a chain — a loop has no
 * top, so the tree would have nowhere to start and every walk up it would never end. The server
 * checks before it writes; this file holds the check, written against a lookup so it can be tested
 * without a database.
 */

/** Why a reporting line was refused, or null when it may be saved. */
export type ReportingRefusal = 'self' | 'cycle';

/**
 * Checks `staffId → managerId` against the existing lines.
 *
 * Walks up from the proposed manager. Meeting `staffId` on the way means the new line would close
 * a loop. `managerOf` answers for one person at a time, so a caller can read the whole map once
 * (the route does) or look each step up.
 */
export async function reportingRefusal(
  staffId: number,
  managerId: number | null,
  managerOf: (id: number) => Promise<number | null> | number | null,
): Promise<ReportingRefusal | null> {
  if (managerId === null) return null;
  if (managerId === staffId) return 'self';

  const seen = new Set<number>();
  let current: number | null = managerId;
  while (current !== null) {
    if (current === staffId) return 'cycle';
    // A loop that already exists further up is not this change's doing; stop rather than spin.
    if (seen.has(current)) return null;
    seen.add(current);
    current = await managerOf(current);
  }
  return null;
}

export interface OrgNode {
  id: number;
  reportsToId: number | null;
}

export interface OrgTreeNode<T extends OrgNode> {
  node: T;
  children: Array<OrgTreeNode<T>>;
}

/**
 * Builds the forest from a flat list.
 *
 * A person whose manager is not in the list (inactive, another department when filtered) becomes a
 * root, so nobody disappears from the chart because their manager did. Children are sorted by the
 * caller's order. A loop that somehow exists in the data is broken at the first repeat rather than
 * followed.
 */
export function buildOrgTree<T extends OrgNode>(nodes: T[]): Array<OrgTreeNode<T>> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<number, T[]>();
  const roots: T[] = [];

  for (const node of nodes) {
    const parent = node.reportsToId;
    if (parent === null || parent === node.id || !byId.has(parent)) {
      roots.push(node);
    } else {
      const list = childrenOf.get(parent) ?? [];
      list.push(node);
      childrenOf.set(parent, list);
    }
  }

  const placed = new Set<number>();
  const grow = (node: T): OrgTreeNode<T> => {
    placed.add(node.id);
    const children = (childrenOf.get(node.id) ?? []).filter((child) => !placed.has(child.id));
    return { node, children: children.map(grow) };
  };

  const forest = roots.map(grow);

  // Anybody not reached sits inside a loop; show them as roots rather than drop them.
  for (const node of nodes) {
    if (!placed.has(node.id)) forest.push(grow(node));
  }
  return forest;
}
