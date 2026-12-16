import { createStandaloneNote, getNewNoteFolderPath } from '../../src/commands/standalone-note';
import type { App } from 'obsidian';
import { createFakeApp } from '../helpers/fake-app';
import { DEFAULT_SETTINGS } from '../../src/settings/settings';
import type { MomentsSettings } from '../../src/settings/settings';

function settings(overrides: Partial<MomentsSettings> = {}): MomentsSettings {
	return { ...DEFAULT_SETTINGS, ...overrides };
}

const result = { title: 'Test', date: '2026-05-21', folder: 'Journal' };

describe('createStandaloneNote', () => {
	it('creates the note inside the given folder', async () => {
		const { app, createdFiles } = createFakeApp({
			existingFolders: ['Journal'],
		});

		const out = await createStandaloneNote(app, settings(), result);

		expect(out.existed).toBe(false);
		expect(createdFiles.map((f) => f.path)).toEqual([
			'Journal/2026-05-21 - Test.md',
		]);
	});

	it('creates the note at the vault root when folder is empty', async () => {
		const { app, createdFiles } = createFakeApp();

		await createStandaloneNote(app, settings(), { ...result, folder: '' });

		expect(createdFiles.map((f) => f.path)).toEqual(['2026-05-21 - Test.md']);
	});

	it('auto-creates the folder when it does not exist', async () => {
		const { app, createdFolders } = createFakeApp();

		await createStandaloneNote(app, settings(), {
			...result,
			folder: 'New/Sub',
		});

		expect(createdFolders).toContain('New/Sub');
	});

	it('does not create a folder that already exists', async () => {
		const { app, createdFolders } = createFakeApp({
			existingFolders: ['Journal'],
		});

		await createStandaloneNote(app, settings(), result);

		expect(createdFolders).toEqual([]);
	});

	it('returns the existing file without creating a duplicate', async () => {
		const { app, createdFiles } = createFakeApp({
			existingFiles: ['Journal/2026-05-21 - Test.md'],
			existingFolders: ['Journal'],
		});

		const out = await createStandaloneNote(app, settings(), result);

		expect(out.existed).toBe(true);
		expect(out.file.path).toBe('Journal/2026-05-21 - Test.md');
		expect(createdFiles).toEqual([]);
	});

	it('renders note content from the noteTemplate setting', async () => {
		const { app, createdFiles } = createFakeApp({
			existingFolders: ['Journal'],
		});

		await createStandaloneNote(
			app,
			settings({ noteTemplate: 'Logged on {{date}}' }),
			result
		);

		expect(createdFiles.map((f) => f.content)).toEqual([
			'Logged on 2026-05-21',
		]);
	});

	it('creates an empty note when noteTemplate is blank', async () => {
		const { app, createdFiles } = createFakeApp({
			existingFolders: ['Journal'],
		});

		await createStandaloneNote(app, settings(), result);

		expect(createdFiles.map((f) => f.content)).toEqual(['']);
	});

	it('normalizes a trailing slash on the folder path', async () => {
		const { app, createdFiles, createdFolders } = createFakeApp({
			existingFolders: ['Journal'],
		});

		await createStandaloneNote(app, settings(), {
			...result,
			folder: 'Journal/',
		});

		// The existing folder is matched — no redundant create.
		expect(createdFolders).toEqual([]);
		expect(createdFiles.map((f) => f.path)).toEqual([
			'Journal/2026-05-21 - Test.md',
		]);
	});

	it('treats a whitespace-only folder as the vault root', async () => {
		const { app, createdFiles, createdFolders } = createFakeApp();

		await createStandaloneNote(app, settings(), {
			...result,
			folder: '   ',
		});

		expect(createdFolders).toEqual([]);
		expect(createdFiles.map((f) => f.path)).toEqual([
			'2026-05-21 - Test.md',
		]);
	});
});

describe('getNewNoteFolderPath', () => {
	function appWith(
		activePath: string | null,
		resolve: (sourcePath: string) => { path: string; root: boolean }
	): { app: App; calls: string[] } {
		const calls: string[] = [];
		const app = {
			workspace: {
				getActiveFile: () => (activePath ? { path: activePath } : null),
			},
			fileManager: {
				getNewFileParent: (sourcePath: string) => {
					calls.push(sourcePath);
					const { path, root } = resolve(sourcePath);
					return { path, isRoot: () => root };
				},
			},
		} as unknown as App;
		return { app, calls };
	}

	it('returns the folder Obsidian resolves for the active file', () => {
		const { app, calls } = appWith('Projects/Plan.md', () => ({
			path: 'Projects',
			root: false,
		}));

		expect(getNewNoteFolderPath(app)).toBe('Projects');
		expect(calls).toEqual(['Projects/Plan.md']);
	});

	it('returns an empty string for the vault root', () => {
		const { app } = appWith('Plan.md', () => ({ path: '/', root: true }));

		expect(getNewNoteFolderPath(app)).toBe('');
	});

	it('passes an empty source path when no file is active', () => {
		const { app, calls } = appWith(null, () => ({
			path: 'Inbox',
			root: false,
		}));

		expect(getNewNoteFolderPath(app)).toBe('Inbox');
		expect(calls).toEqual(['']);
	});
});
