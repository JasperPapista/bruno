const path = require('node:path');
const { isDenied, resolveDenylist, defaultClassify } = require('./mount');

describe('mount denylist', () => {
  test('plain folder paths deny the folder and its descendants without matching prefixes', () => {
    const denylist = resolveDenylist(['parent/child']);

    expect(isDenied('parent/child', denylist)).toBe(true);
    expect(isDenied('parent/child/request.bru', denylist)).toBe(true);
    expect(isDenied('parent/children/request.bru', denylist)).toBe(false);
  });

  test('preserves glob matching for default denylist entries', () => {
    expect(isDenied('nested/.DS_Store', resolveDenylist())).toBe(true);
  });

  test('folder entries with a trailing separator deny the folder and its descendants', () => {
    const denylist = resolveDenylist(['hidden/']);

    expect(isDenied('hidden', denylist)).toBe(true);
    expect(isDenied('hidden/request.bru', denylist)).toBe(true);
    expect(isDenied('hidden-other/request.bru', denylist)).toBe(false);
  });

  test('a glob denies the path it matches and not files beneath that directory', () => {
    const denylist = resolveDenylist(['**/hidden']);

    expect(isDenied('nested/hidden', denylist)).toBe(true);
    expect(isDenied('nested/hidden/request.bru', denylist)).toBe(false);
    expect(isDenied('nested/visible/request.bru', denylist)).toBe(false);
  });

  test('a trailing slash on a glob does not match every path', () => {
    expect(isDenied('foo/bar.bru', resolveDenylist(['**/']))).toBe(false);
    expect(isDenied('visible.bru', resolveDenylist(['*/']))).toBe(false);
    expect(isDenied('dir/file.bru', resolveDenylist(['*/']))).toBe(false);
  });

  test('skips empty and slash-only plain patterns', () => {
    const denylist = resolveDenylist(['', '/', '//', 'hidden']);

    expect(isDenied('hidden/request.bru', denylist)).toBe(true);
    expect(isDenied('visible.bru', denylist)).toBe(false);
  });

  test('walk prunes plain ignored directories without descending', () => {
    const fs = require('node:fs');
    const os = require('node:os');
    const path = require('node:path');
    const { walk } = require('./mount');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bruno-walk-deny-'));

    try {
      fs.mkdirSync(path.join(root, 'hidden'));
      fs.writeFileSync(path.join(root, 'hidden', 'request.bru'), 'hidden');
      fs.writeFileSync(path.join(root, 'visible.bru'), 'visible');

      const files = walk(root, resolveDenylist(['hidden'])).map((f) => f.relativePath);
      expect(files).toEqual(['visible.bru']);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test('walk still lists files under a directory that only matches a non-cascading glob', () => {
    const fs = require('node:fs');
    const os = require('node:os');
    const path = require('node:path');
    const { walk } = require('./mount');
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bruno-walk-glob-'));

    try {
      fs.mkdirSync(path.join(root, 'nested', 'hidden'), { recursive: true });
      fs.writeFileSync(path.join(root, 'nested', 'hidden', 'request.bru'), 'nested-hidden');
      fs.writeFileSync(path.join(root, 'visible.bru'), 'visible');

      const files = walk(root, resolveDenylist(['**/hidden'])).map((f) => f.relativePath).sort();
      expect(files).toEqual([
        path.join('nested', 'hidden', 'request.bru'),
        'visible.bru'
      ].sort());
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('defaultClassify — environments', () => {
  const classify = (...segments) => defaultClassify(path.join(...segments));

  test('a file directly in environments/ is an environment', () => {
    expect(classify('environments', 'local.yml')).toEqual({ format: 'yml', type: 'environment' });
  });

  test('a file in a folder under environments/ is a sub-environment of that folder', () => {
    expect(classify('environments', 'local', 'admin.yml')).toEqual({ format: 'yml', type: 'subEnvironment' });
    expect(classify('environments', 'local', 'admin.bru')).toEqual({ format: 'bru', type: 'subEnvironment' });
  });

  test('a sub-environment named like a folder root is still a sub-environment', () => {
    expect(classify('environments', 'local', 'folder.yml')).toEqual({ format: 'yml', type: 'subEnvironment' });
  });

  test('files nested deeper than one folder under environments/ are not read', () => {
    expect(classify('environments', 'local', 'admin', 'extra.yml')).toBeNull();
  });

  test('an environments folder below the collection root holds requests as usual', () => {
    expect(classify('api', 'environments', 'local', 'get.yml')).toEqual({ format: 'yml', type: 'request' });
  });
});
