import { getEffectiveVariables } from './utils';

const variable = (name, value, extra = {}) => ({ name, value, enabled: true, secret: false, ...extra });

describe('getEffectiveVariables', () => {
  it('keeps the later row of a name, as an override comes after what it overrides', () => {
    const inherited = variable('username', 'guest', { inheritedFrom: { name: 'local', uid: 'env-local' } });
    const own = variable('username', 'admin');

    expect(getEffectiveVariables([inherited, own])).toEqual([own]);
  });

  it('keeps a secret over a plain row of the same name, wherever it comes', () => {
    const secret = variable('token', 'secret', { secret: true });

    expect(getEffectiveVariables([secret, variable('token', 'plain')])).toEqual([secret]);
  });

  it('drops disabled and unnamed rows', () => {
    expect(getEffectiveVariables([variable('a', '1', { enabled: false }), variable('', '2')])).toEqual([]);
  });
});
