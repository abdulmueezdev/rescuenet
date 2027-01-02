import type { Step } from './model'

const actions: Record<string, string> = {
  Discover: 'A new computer asks everyone nearby for an address so it can receive messages.',
  Offer: 'A computer that gives out addresses offers one it can spare.',
  Request: 'The new computer asks to use the address it was offered.',
  ACK: 'The reply confirms that the computer can use this address for a limited time.',
  'Enter the access port': 'The switch checks which group the sending computer belongs to.',
  'Tag the trunk':
    'The switch marks the message with its group before sending it down a shared cable.',
  'Route between subinterfaces': 'A router passes the message from one group to another.',
  'Deliver on the access port': 'The message reaches the cable leading to the receiving computer.',
  'DNS query': 'The computer asks where to find the website by name.',
  'DNS answer': 'The reply gives the computer the address of the website.',
  SYN: 'The computer asks the website to open a connection.',
  'SYN + ACK': 'The website agrees and asks whether the computer can hear it.',
  'HTTP GET': 'The computer asks the website for a page.',
  'HTTP response': 'The website sends the requested page back.',
  'FTP control': 'The computer opens a conversation to ask for files.',
  'Active FTP data': 'The file service opens a separate connection to move the file.',
  'SMTP submission': 'The sender hands a message to the mail service.',
  'POP3 retrieval': 'The receiving computer asks the mail service for its messages.',
  'POP3 response': 'The mail service sends the messages to the receiving computer.',
  'Forward along the selected route': 'The message follows the best available path to the team.',
}

const decisions: Record<string, string> = {
  disabled: 'This computer does not ask for an address because automatic requests are off.',
  blocked_by_acl: 'An access rule stops this message before it can reach its destination.',
  unsupported: 'This simulator cannot show this kind of exchange.',
  unreachable: 'There is no connected path for the message to reach its destination.',
  relax: 'The network has found a better path to this point and saves it for comparison.',
  keep: 'The new path is no better than the one already found.',
  settled: 'The network has finished finding the cheapest way to reach this point.',
  inside: 'A computer inside the network starts a conversation with a computer outside.',
  translate:
    'The outgoing message gets a shared address and a number to identify this conversation.',
  lookup: 'The network checks the conversation number to find who should get the reply.',
  reverse: 'The reply gets the address of the computer that started the conversation.',
}

export function plainStep(step: Pick<Step, 'decision' | 'title' | 'id'>) {
  if (step.title === 'ACK' && step.id.startsWith('dns-http-'))
    return 'The computer confirms that both sides are ready to talk.'
  return (
    decisions[step.decision] ??
    actions[step.title] ??
    'Follow the highlighted part of the map to see where the message goes next.'
  )
}
