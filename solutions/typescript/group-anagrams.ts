function groupAnagrams(words: string[]): string[][] {
  const groups = new Map<string, string[]>();
  for (const w of words) {
    const key = [...w].sort().join('');
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }
  return [...groups.values()];
}
