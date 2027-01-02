export const GLOSSARY_TERMS = {
  'ICMP proxy':
    'A diagnostic ping model RescueNet uses to check whether a path is open instead of sending real emergency alerts.',
  OSPF: 'Open Shortest Path First: routers share link costs and pick the lowest-cost path using Dijkstra search.',
  DORA: 'Discover, Offer, Request, Acknowledge: the four messages a PC exchanges with DHCP to get an IP address.',
  'NAT/PAT':
    'Translates private department addresses to one shared public address and uses port numbers to match each reply.',
  'Backup path': 'Messages can still arrive by a different path when the main one fails.',
  'Route cost':
    'A numeric weight routers use to compare paths, not elapsed seconds or real travel time.',
  VLAN: 'A virtual LAN separating staff and operations traffic on the same switch until a router connects them.',
} as const

export type GlossaryTermKey = keyof typeof GLOSSARY_TERMS

export const PRIMARY_GLOSSARY_KEYS: readonly GlossaryTermKey[] = [
  'ICMP proxy',
  'OSPF',
  'DORA',
  'NAT/PAT',
]
