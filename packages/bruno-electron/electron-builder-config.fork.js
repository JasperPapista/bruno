// Builds this fork as its own app, next to an installed official Bruno: its own app id, name and
// data folder (Electron derives userData from the product name), ad-hoc signed, no notarization.
const base = require('./electron-builder-config');

const productName = 'Bruno Fork';

module.exports = {
  ...base,
  appId: 'com.github.jasperpapista.bruno-fork',
  productName,
  extraMetadata: {
    ...base.extraMetadata,
    name: 'bruno-fork',
    productName,
    ...(process.env.BRUNO_FORK_VERSION ? { version: process.env.BRUNO_FORK_VERSION } : {})
  },
  afterSign: null,
  mac: {
    ...base.mac,
    // Ad-hoc signing: Apple Silicon refuses to launch unsigned code, and without a Developer ID
    // the hardened runtime's library validation would reject Electron's own frameworks.
    identity: '-',
    hardenedRuntime: false,
    requirements: undefined,
    notarize: false,
    target: [
      { target: 'dmg', arch: ['arm64'] },
      { target: 'zip', arch: ['arm64'] }
    ]
  }
};
