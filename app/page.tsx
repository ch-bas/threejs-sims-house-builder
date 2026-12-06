'use client';

import dynamic from 'next/dynamic';
import { BOOT_LINE, bootLine, bootTextScript } from '@/components/room-organizer/lib/boot-text';
import { reloadOnceForChunkError } from '@/components/room-organizer/lib/chunk-reload';

// Start the 3D engine download together with the editor chunk instead of
// after it (#413). use-three-scene imports the same modules; webpack shares
// the in-flight chunk requests, so this only removes the editor → engine hop.
// Failures are left to that hook, which reports them and owns chunk recovery.
function prefetchEngine(): void {
  Promise.all([
    import('@/components/room-organizer/three/three-runtime'),
    import('three/examples/jsm/controls/OrbitControls.js'),
    import('three/examples/jsm/environments/RoomEnvironment.js'),
  ]).catch(() => undefined);
}

const RoomOrganizer = dynamic(
  () => {
    prefetchEngine();
    // The opening language's dictionary loads beside the editor chunk, so the
    // editor's first frame is already in it (#1038); it never fails the load.
    const language = import('@/components/room-organizer/lib/language')
      .then((module) => module.startLanguage())
      .catch(() => undefined);
    return Promise.all([import('@/components/room-organizer'), language])
      // No guard clearing or ready signal here: the engine chunk is still to
      // come, and clearing on the editor chunk alone looped forever when the
      // engine one kept failing (#499). use-three-scene signals ready.
      .then(([module]) => module.RoomOrganizer)
      .catch((err) => {
        // A returning visitor after a redeploy can load cached HTML whose
        // hashed editor chunk now 404s; next/dynamic would otherwise show the
        // loading fallback forever. Reload once to fetch fresh assets.
        if (reloadOnceForChunkError(err)) {
          // A reload is navigating away — render nothing in the meantime.
          return function ChunkReloading(): null {
            return null;
          };
        }
        throw err; // persistent failure → error boundary (offers a reset)
      });
  },
  {
    ssr: false,
    loading: () => <BootBox />,
  }
);

// The loading line in the visitor's language (#1159). The prerendered box
// says English; the script after it swaps the text before the first paint.
// React renders this fallback again on the client (it sits in a boundary
// the prerender left to the client), where it reads the language itself.
const BOOT_SCRIPT = bootTextScript(BOOT_LINE);

function BootBox(): JSX.Element {
  const { lang, text } = bootLine();
  return (
    <div
      className="pc-world"
      style={{
        position: 'fixed',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      <div
        className="pc-glass pc-glass--dark"
        // The text's own language: capitals follow its rules under any page language (#1147).
        lang={lang}
        style={{ padding: '18px 28px', textAlign: 'center' }}
      >
        <p
          data-boot="0"
          style={{
            margin: 0,
            fontFamily: 'var(--pc-font-display)',
            fontWeight: 700,
            color: 'var(--pc-paper)',
            letterSpacing: 'var(--pc-tr-caps)',
            textTransform: 'uppercase',
            fontSize: 14,
          }}
        >
          {text}
        </p>
      </div>
      <script dangerouslySetInnerHTML={{ __html: BOOT_SCRIPT }} />
    </div>
  );
}

export default function Page(): JSX.Element {
  return <RoomOrganizer />;
}
