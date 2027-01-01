import { Link } from 'react-router'
import { usePageMeta } from './usePageMeta'

export function LabsPlaceholderPage() {
  usePageMeta(
    'Protocol labs',
    'Interactive VLAN, DHCP, DNS, OSPF, and ACL lessons are scheduled for milestone M05.',
  )
  return (
    <section className="intro wrap">
      <h1 className="text-balance">Protocol labs</h1>
      <p className="text-pretty">
        Step-by-step lessons on VLANs, DHCP, DNS and routing are planned for milestone M05. You can
        test live link failures and route traces on the network page now.
      </p>
      <div className="flex flex-wrap gap-3 mt-6">
        <Link className="pill primary" to="/network">
          View network
        </Link>
        <Link className="pill" to="/command">
          Open command center
        </Link>
      </div>
    </section>
  )
}
