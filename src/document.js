export function openMarkdownSession(host, keepDraft) {
  return host.document.session({
    merge(base, outside, mine) {
      if (outside === base) return mine;
      if (mine !== base && mine !== outside) keepDraft(mine);
      return outside;
    }
  });
}
