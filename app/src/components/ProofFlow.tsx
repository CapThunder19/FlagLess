import { Icon } from './Icon';

/** Hero illustration: the flag stays on the device; only a proof reaches the chain. */
export function ProofFlow() {
  return (
    <div className="proofflow" aria-label="How a Flagless claim works">
      <div className="pf-node device">
        <div className="pf-head">
          <Icon name="device" /> Your device
        </div>
        <code className="pf-secret">
          flag{'{'}
          <span className="blur">9f3a1c7e…d04b</span>
          {'}'}
        </code>
        <span className="pf-tag private">
          <Icon name="lock" size={13} /> never leaves
        </span>
      </div>

      <div className="pf-wire" aria-hidden="true">
        <span className="pf-pulse" />
        <span className="pf-wire-label">ZK proof</span>
      </div>

      <div className="pf-node chain">
        <div className="pf-head">
          <Icon name="chain" /> Midnight
        </div>
        <ul className="pf-list">
          <li>
            <Icon name="check" size={14} /> proof valid
          </li>
          <li>
            <Icon name="check" size={14} /> nullifier <code>7c1e…</code>
          </li>
          <li className="muted">
            <Icon name="x" size={14} /> flag: <em>not here</em>
          </li>
        </ul>
      </div>

      <div className="pf-node bot">
        <div className="pf-head">
          <Icon name="bot" /> Front-running bot
        </div>
        <p>Nothing to copy. A replay only credits you, and only once.</p>
      </div>
    </div>
  );
}
