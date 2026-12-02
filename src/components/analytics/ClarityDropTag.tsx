import { getActiveDropIds } from '@/lib/ceramic-sale-state';
import { dropTagValue } from '@/lib/clarity';
import { ClaritySessionTags } from './ClaritySessionTags';

/**
 * Reads the drops on sale now and hands the Clarity tags to the client.
 * Rendered in the layout inside a `<Suspense fallback={null}>`, so the read
 * streams in after the page and never delays it, even when Supabase is slow.
 */
export async function ClarityDropTag() {
  const drop = dropTagValue(await getActiveDropIds());
  return <ClaritySessionTags drop={drop} />;
}
