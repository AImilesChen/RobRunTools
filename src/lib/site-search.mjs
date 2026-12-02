const normalize = value => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');

export function prepareSearch(groups) {
  return groups.map(({ label, entries }) => ({
    label,
    entries: entries.map(entry => {
      const key = normalize(entry.name);
      const aliases = (entry.aliases ?? []).map(normalize);
      return { ...entry, key, aliases, terms: normalize([key, ...aliases, entry.detail, entry.keywords].join(' ')) };
    }),
  }));
}

export function findSearchGroups(groups, query, suggestionLimit = 0) {
  const key = normalize(query);
  if (!key) return [];
  const terms = key.split(' ');
  const matches = groups.flatMap(({ label, entries }) => {
    const hits = entries.filter(entry => terms.every(term => entry.terms.includes(term)));
    const rank = entry => entry.key === key || entry.aliases.includes(key) ? 3
      : entry.key.startsWith(key) ? 2 : entry.key.includes(key) ? 1 : 0;
    hits.sort((a, b) => rank(b) - rank(a));
    return hits.length ? [{
      label, count: hits.length, rank: rank(hits[0]),
      matches: suggestionLimit ? hits.slice(0, suggestionLimit) : hits,
    }] : [];
  });
  if (suggestionLimit) {
    matches.sort((a, b) => b.rank - a.rank);
    return matches.slice(0, 4);
  }
  return matches;
}
