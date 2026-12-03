import type {
  OwnershipPartyDto,
  OwnershipRelationshipDto,
  OwnershipSnapshotDto,
} from '@/shared/api/generated';

export const ownershipRoot = 'root';
export function emptyOwnership(): OwnershipSnapshotDto {
  return { parties: [], relationships: [], beneficiaries: [], evidence: [] };
}

export function ownershipTree(snapshot: OwnershipSnapshotDto) {
  const parties = new Map(snapshot.parties.map((party) => [party.id, party]));
  const expanded = new Set<string>([ownershipRoot]);
  const rows: {
    edge: OwnershipRelationshipDto;
    party: OwnershipPartyDto;
    level: number;
    repeated: boolean;
  }[] = [];
  const children = new Map<string, OwnershipRelationshipDto[]>();
  for (const edge of snapshot.relationships) {
    const edges = children.get(edge.companyId) ?? [];
    edges.push(edge);
    children.set(edge.companyId, edges);
  }
  function visit(id: string, level: number) {
    for (const edge of children.get(id) ?? []) {
      const party = parties.get(edge.ownerId);
      if (!party) continue;
      const repeated = expanded.has(party.id);
      rows.push({ edge, party, level, repeated });
      if (!repeated) {
        expanded.add(party.id);
        visit(party.id, level + 1);
      }
    }
  }
  visit(ownershipRoot, 0);
  return rows;
}

export function partyName(
  snapshot: OwnershipSnapshotDto,
  id: string,
  companyName: string,
) {
  return id === ownershipRoot
    ? companyName
    : (snapshot.parties.find((party) => party.id === id)?.name ?? 'Участник');
}

export function relationshipLabel(
  edge: OwnershipRelationshipDto,
  snapshot: OwnershipSnapshotDto,
  companyName: string,
) {
  return (
    partyName(snapshot, edge.ownerId, companyName) +
    ' → ' +
    partyName(snapshot, edge.companyId, companyName)
  );
}

export function relatedEdges(
  snapshot: OwnershipSnapshotDto,
  id: string,
): OwnershipRelationshipDto[] {
  const pending = [id];
  const visited = new Set<string>();
  const edges: OwnershipRelationshipDto[] = [];
  for (const next of pending) {
    if (visited.has(next)) continue;
    visited.add(next);
    for (const edge of snapshot.relationships) {
      if (edge.ownerId === next) {
        edges.push(edge);
        pending.push(edge.companyId);
      }
    }
  }
  return edges;
}

export function removeOwnershipLink(
  snapshot: OwnershipSnapshotDto,
  id: string,
): OwnershipSnapshotDto {
  const candidate = {
    ...snapshot,
    relationships: snapshot.relationships.filter((edge) => edge.id !== id),
  };
  const reachable = ownershipTree(candidate);
  const parties = new Set(reachable.map((row) => row.party.id));
  const edges = new Set(reachable.map((row) => row.edge.id));
  const result = {
    ...candidate,
    parties: candidate.parties.filter((party) => parties.has(party.id)),
    relationships: candidate.relationships.filter((edge) => edges.has(edge.id)),
  };
  return {
    ...result,
    beneficiaries: result.beneficiaries
      .filter((item) => parties.has(item.partyId))
      .map((item) => {
        const ancestors = new Set(
          relatedEdges(result, item.partyId).map((edge) => edge.id),
        );
        return {
          ...item,
          relationshipIds: item.relationshipIds.filter((edge) =>
            ancestors.has(edge),
          ),
        };
      }),
    evidence: result.evidence.map((item) => ({
      ...item,
      partyIds: item.partyIds.filter((party) => parties.has(party)),
      relationshipIds: item.relationshipIds.filter((edge) => edges.has(edge)),
    })),
  };
}
