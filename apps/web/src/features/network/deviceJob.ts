import { type Device, sites } from '../../lib/api'

const serverRoles: Record<string, string> = {
  HTTP: 'Sends web pages to computers and serves as the starting point for emergency alerts.',
  DNS: 'Looks up a website name and tells the computer which address to contact.',
  FTP: 'Stores files that people with permission can send or collect.',
  EMAIL: 'Accepts outgoing mail and holds messages for people to collect.',
  Internet: 'Stands in for a computer outside RescueNet that the teams can try to reach.',
}

export function deviceJob({ id, type }: Pick<Device, 'id' | 'type'>) {
  const team = sites.find((site) => site.id[0] === id[0])?.name
  switch (type) {
    case 'Router':
      if (id === 'ISP') return 'Passes messages between RescueNet and the simulated outside world.'
      return team
        ? `Connects the ${team} team's computers to the rest of the network and passes their messages along.`
        : 'Connects the four teams to shared services and the way out to the internet.'
    case 'Switch':
      if (id === 'CentralSwitch')
        return 'Joins the four teams so they can send messages to one another and to shared services.'
      if (id === 'SSwitch')
        return 'Connects the computers that provide shared services such as email and websites.'
      return `Passes messages between computers in the ${team} team and sends outside messages to its router.`
    case 'Pc':
      return id.includes('Staff')
        ? `Lets ${team} staff use shared services such as email and websites.`
        : `Gives the ${team} team a computer for coordinating its emergency response.`
    case 'Server':
      return serverRoles[id] ?? 'Provides a shared service to other computers on the network.'
    case 'Power Distribution Device':
      return 'Supplies electricity to equipment and carries no messages.'
  }
}
