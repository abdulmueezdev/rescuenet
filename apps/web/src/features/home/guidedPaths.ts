export interface GuidedPath {
  id: 'report' | 'network' | 'labs'
  number: string
  title: string
  summary: string
  ctaLabel: string
  to: string
  steps: string
  minutes: string
  level: string
  accent: string
}

export const GUIDED_PATHS: readonly GuidedPath[] = [
  {
    id: 'report',
    number: '01',
    title: 'Report an emergency',
    summary: 'Start a session, classify a report, notify teams, and release units.',
    ctaLabel: 'Report an emergency →',
    to: '/command?intent=report',
    steps: '5 steps',
    minutes: '4 min',
    level: 'Beginner',
    accent: 'var(--color-lavender)',
  },
  {
    id: 'network',
    number: '02',
    title: 'Explore the network',
    summary: 'Inspect the saved topology, disable a cable, and trace the backup path.',
    ctaLabel: 'Explore the network →',
    to: '/network',
    steps: '3 steps',
    minutes: '3 min',
    level: 'Beginner',
    accent: 'var(--color-electric-blue)',
  },
  {
    id: 'labs',
    number: '03',
    title: 'Learn a lab',
    summary: 'Step through VLANs, DHCP, DNS/HTTP, FTP/email, OSPF, and NAT/PAT.',
    ctaLabel: 'Learn a lab →',
    to: '/labs',
    steps: '6 labs',
    minutes: '10 min',
    level: 'Guided',
    accent: 'var(--color-mint-pop)',
  },
]
