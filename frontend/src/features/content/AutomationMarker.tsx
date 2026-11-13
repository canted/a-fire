import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Button } from '../../components/Button';
import { Icon } from '../../components/Icon';
import { PopupMenu } from '../../components/PopupMenu';
import { tokens } from '../../styles/tokens';

/** Attribution of the transfer action, not authorship of the work. */
export function AutomationMarker({ action = 'added', size = 20 }: { action?: 'added' | 'shared'; size?: number }) {
  const anchor = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const label = action === 'shared' ? 'Shared by automation' : 'Added by automation';
  return <>
    <Button ref={anchor} emphasis="bare" size="icon" accessibilityLabel={label} hasPopup expanded={open} onPress={() => setOpen(true)}>
      <Icon name="lightningFill" size={size} color={tokens.gray50} />
    </Button>
    <PopupMenu mode="menu" open={open} title={label} anchor={anchor} onClose={() => setOpen(false)}
      actions={[{ id: 'automation', label, onSelect: () => setOpen(false) }]} />
  </>;
}
