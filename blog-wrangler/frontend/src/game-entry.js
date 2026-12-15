// The public snapshot stays anonymous and is reachable by the external game.
export function spriteGameUrl(isLight) {
  const url = new URL('https://destroy.spritefusion.com/x?from=badge')
  url.searchParams.set('url', 'flandretiamat.dpdns.org/map-' + (isLight ? 'light' : 'dark'))
  return url.href
}

export function scarletEntryUrl(isLight) {
  return '/scarlet-entry?theme=' + (isLight ? 'light' : 'dark') + '&motion=full'
}
