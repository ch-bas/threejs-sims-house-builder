// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorViewProvider } from '../contexts/editor-view-context';
import { createEditorViewStore } from '../hooks/editor-view-store';
import { BACKUP_FAILED_MESSAGE } from '../hooks/use-backup-reminder';
import { autoAnswerConfirms, type AutoAnswer } from '../lib/__testfixtures__/confirm';
import { makeFloor, makeItem, makeLayout, makeViewSettings } from '../lib/__testfixtures__/fixtures';
import { createBackup } from '../lib/backup';
import { readStorageCare } from '../lib/backup-reminder';
import { BLOB_SWEEP_KEY } from '../lib/blob-sweep';
import { subscribeNotices } from '../lib/editor-notices';
import { deleteNamedLayout, listSavedLayouts, loadNamedLayout, saveNamedLayout } from '../lib/library';
import { deleteFromAlbum, openAlbum, resetAlbumForTests } from '../lib/photo-album';
import { downloadTextFile } from '../lib/plan-export/download';
import { measureStorage } from '../lib/storage-meter';
import { listSnapshots, recordSnapshot } from '../lib/version-history';
import { USAGE_COUNT_STORAGE_KEY, loadUsageCountChoice } from '../lib/visit-count';
import { StoragePanel } from './storage-panel';
import type { GameMode, RoomLayout } from '../lib/types';

vi.mock('../lib/plan-export/download', async (original) => ({
  ...(await original<typeof import('../lib/plan-export/download')>()),
  downloadTextFile: vi.fn(),
}));

function house(name: string, items: number): RoomLayout {
  return makeLayout({
    id: `id-${name}`,
    name,
    floors: [makeFloor({ items: Array.from({ length: items }, (_, i) => makeItem({ id: `${name}${i}`, position: { x: i, z: 0 } })) })],
  });
}

function setup(mode: GameMode = 'build') {
  const store = createEditorViewStore(makeViewSettings());
  store.getState().actions.setGameMode(mode);
  const onStorageChanged = vi.fn();
  render(
    <EditorViewProvider store={store}>
      <StoragePanel currentLayout={house('Current', 2)} onStorageChanged={onStorageChanged} />
    </EditorViewProvider>
  );
  const button = (name: RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
  return { button, onStorageChanged };
}

async function chooseFile(text: string): Promise<void> {
  const input = document.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File([text], 'backup.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    fireEvent.change(input);
    await Promise.resolve();
  });
}

describe('storage card (#615, #620)', () => {
  let answers: AutoAnswer | null = null;
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    answers?.stop();
    answers = null;
    cleanup();
    vi.restoreAllMocks();
  });

  it('meters what is stored and lists each saved layout with a delete', () => {
    saveNamedLayout(house('Cottage', 3), 'Cottage');
    setup();
    expect(screen.getByRole('meter', { name: 'Browser storage used' })).toBeTruthy();
    expect(screen.getByText('Saved layouts', { selector: 'span' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete saved layout Cottage' })).toBeTruthy();
  });

  it('re-measures after a save or delete made elsewhere in this tab (#711)', () => {
    setup();
    expect(screen.queryByRole('button', { name: 'Delete saved layout Cottage' })).toBeNull();
    act(() => {
      saveNamedLayout(house('Cottage', 3), 'Cottage');
    });
    expect(screen.getByRole('button', { name: 'Delete saved layout Cottage' })).toBeTruthy();
    act(() => {
      deleteNamedLayout('cottage');
    });
    expect(screen.queryByRole('button', { name: 'Delete saved layout Cottage' })).toBeNull();
  });

  it('deletes a saved layout and every restore point only after a yes to a danger question', async () => {
    saveNamedLayout(house('Cottage', 3), 'Cottage');
    recordSnapshot(house('Cottage', 3), { force: true });
    answers = autoAnswerConfirms(false);
    const { button, onStorageChanged } = setup();
    await act(async () => {
      fireEvent.click(button(/Delete saved layout Cottage/));
      fireEvent.click(button(/Delete all restore points/));
      await Promise.resolve();
    });
    expect(listSavedLayouts()).toHaveLength(1);
    expect(listSnapshots()).toHaveLength(1);
    expect(answers.asked.map((request) => request.danger)).toEqual([true, true]);
    answers.stop();

    answers = autoAnswerConfirms(true);
    await act(async () => {
      fireEvent.click(button(/Delete saved layout Cottage/));
      fireEvent.click(button(/Delete all restore points/));
      await Promise.resolve();
    });
    await waitFor(() => expect(listSavedLayouts()).toHaveLength(0));
    expect(listSnapshots()).toHaveLength(0);
    expect(onStorageChanged).toHaveBeenCalledTimes(2);
  });

  it('restore asks first, says what the file holds, and only adds', async () => {
    saveNamedLayout(house('Cottage', 8), 'Cottage');
    const before = loadNamedLayout(listSavedLayouts()[0]!.id);
    localStorage.clear();
    saveNamedLayout(house('Cottage', 3), 'Cottage');
    const text = JSON.stringify({ ...createBackup(house('Backed up', 4)), library: [{ name: 'Cottage', savedAt: 1, layout: before }] });
    answers = autoAnswerConfirms(true);
    const { onStorageChanged } = setup();
    await chooseFile(text);
    await waitFor(() => expect(onStorageChanged).toHaveBeenCalled());
    expect(answers.asked).toHaveLength(1);
    expect(answers.asked[0]!.body).toContain('a house, 1 saved layout');
    expect(answers.asked[0]!.body).toContain('never replaces or deletes your houses, sets or settings');
    const names = listSavedLayouts().map((entry) => entry.name).sort();
    expect(names).toEqual(['Backed up (backup)', 'Cottage', 'Cottage (backup)']);
  });

  it('a no to the restore question writes nothing', async () => {
    answers = autoAnswerConfirms(false);
    setup();
    await chooseFile(JSON.stringify(createBackup(house('Backed up', 4))));
    await waitFor(() => expect(answers?.asked).toHaveLength(1));
    expect(listSavedLayouts()).toEqual([]);
  });

  it('restoring is off while exploring; backing up stays on', () => {
    const { button } = setup('live');
    expect(button(/Restore…/).disabled).toBe(true);
    expect(button(/Back up all/).disabled).toBe(false);
  });

  it('says whether the browser keeps the houses, and when the last backup was (#928)', async () => {
    vi.stubGlobal('navigator', { ...navigator, storage: { persisted: () => Promise.resolve(false) } });
    try {
      const { button } = setup();
      expect(screen.getByText('No backup yet')).toBeTruthy();
      await waitFor(() => expect(screen.getByText('May be cleared by the browser')).toBeTruthy());
      act(() => button(/Back up all/).click());
      await waitFor(() => expect(screen.getByText('Last backup just now')).toBeTruthy());
      expect(readStorageCare().lastBackupAt).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('a backup file that couldn’t be written is not recorded, and says so (#928)', async () => {
    vi.mocked(downloadTextFile).mockImplementationOnce(() => {
      throw new Error('blocked');
    });
    const notices: string[] = [];
    const unsubscribe = subscribeNotices((notice) => notices.push(notice.message));
    try {
      const { button } = setup();
      act(() => button(/Back up all/).click());
      await waitFor(() => expect(notices).toContain(BACKUP_FAILED_MESSAGE));
      expect(readStorageCare().lastBackupAt).toBeNull();
      expect(screen.getByText('No backup yet')).toBeTruthy();
    } finally {
      unsubscribe();
    }
  });

  it('turns the backup reminder off and on again (#928)', () => {
    setup();
    const remind = screen.getByRole('checkbox', { name: 'Remind me to back up' }) as HTMLInputElement;
    expect(remind.checked).toBe(true);
    act(() => remind.click());
    expect(readStorageCare().remindersOff).toBe(true);
    expect(remind.checked).toBe(false);
    act(() => remind.click());
    expect(readStorageCare().remindersOff).toBe(false);
  });

  it('turns the anonymous usage count off and on again for this device (#1037)', () => {
    vi.stubEnv('NEXT_PUBLIC_GOATCOUNTER', 'housebuilder');
    try {
      setup();
      const count = screen.getByRole('checkbox', { name: 'Anonymous usage count' }) as HTMLInputElement;
      expect(screen.getByText('Counts visits and a few actions, anonymously: no cookies, no house data.')).toBeTruthy();
      expect(count.checked).toBe(true);
      expect(localStorage.getItem(USAGE_COUNT_STORAGE_KEY)).toBeNull();
      act(() => count.click());
      expect(count.checked).toBe(false);
      expect(loadUsageCountChoice()).toBe(false);
      expect(localStorage.getItem(USAGE_COUNT_STORAGE_KEY)).toBe('off');
      act(() => count.click());
      expect(count.checked).toBe(true);
      expect(localStorage.getItem(USAGE_COUNT_STORAGE_KEY)).toBe('on');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('shows no usage count switch in a build without a counter (#1037)', () => {
    vi.stubEnv('NEXT_PUBLIC_GOATCOUNTER', '');
    try {
      setup();
      expect(screen.queryByRole('checkbox', { name: 'Anonymous usage count' })).toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('shows no keep line where the browser can’t say', () => {
    vi.stubGlobal('navigator', { ...navigator, storage: undefined });
    try {
      setup();
      expect(screen.queryByText(/by the browser/)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('storage card: the Album line (#912)', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    cleanup();
    resetAlbumForTests();
  });

  function photo(id: string, takenAt: number) {
    return { id, houseId: 'house-a', takenAt, hour: 12, weather: 'clear' as const, image: new ArrayBuffer(2048), imageType: 'image/jpeg', thumb: null };
  }

  it('shows the album’s photos and size apart from the bar, and follows a delete', async () => {
    const album = await openAlbum(null);
    await album.put(photo('a', 1000));
    await album.put(photo('b', 2000));
    setup();
    const line = await screen.findByTestId('storage-album');
    expect(line.textContent).toContain('Photo album');
    expect(line.textContent).toContain('2 photos');
    expect(line.textContent).toContain('4.0 KB');
    // jsdom has no IndexedDB: the album is this tab's, and the line says so.
    expect(line.textContent).toContain('these photos go when the tab closes');
    // The album isn't localStorage: the meter's figure leaves it out.
    expect(screen.getByRole('meter', { name: 'Browser storage used' }).getAttribute('aria-valuenow')).toBe(String(measureStorage(localStorage).total));
    await act(async () => {
      await deleteFromAlbum(['a']);
    });
    await waitFor(() => expect(screen.getByTestId('storage-album').textContent).toContain('1 photo'));
    await act(async () => {
      await deleteFromAlbum(['b']);
    });
    await waitFor(() => expect(screen.queryByTestId('storage-album')).toBeNull());
  });

  it('measures nothing while the card is hidden (the closed drawer), and measures once it shows', async () => {
    const album = await openAlbum(null);
    await album.put(photo('a', 1000));
    type Box = { contentRect: { width: number; height: number } };
    let report: ((entries: Box[]) => void) | null = null;
    class HiddenUntilToldObserver {
      constructor(callback: (entries: Box[]) => void) {
        report = callback;
      }
      observe(): void {
        // The closed drawer: display none, a 0 × 0 box.
        report?.([{ contentRect: { width: 0, height: 0 } }]);
      }
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', HiddenUntilToldObserver);
    try {
      setup();
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
      expect(screen.queryByTestId('storage-album')).toBeNull();
      act(() => report?.([{ contentRect: { width: 280, height: 400 } }]));
      expect((await screen.findByTestId('storage-album')).textContent).toContain('1 photo');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('has no Album line with no photos', async () => {
    setup();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('storage-album')).toBeNull();
  });
});

describe('storage card: what the clean-up freed (#1269)', () => {
  it('shows the count and size, and nothing before anything was freed', () => {
    setup();
    expect(screen.queryByTestId('storage-freed')).toBeNull();
    cleanup();
    localStorage.setItem(BLOB_SWEEP_KEY, JSON.stringify({ sweptAt: 1, unnamed: {}, freed: { count: 3, bytes: 2_621_440 } }));
    setup();
    expect(screen.getByTestId('storage-freed').textContent).toBe('Cleared from the database: 3 unused images and models2.5 MB');
  });
});
