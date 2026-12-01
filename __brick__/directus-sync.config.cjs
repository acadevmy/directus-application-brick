// Schema, configuration and sample data of this Directus, versioned in git.
// See https://tractr.github.io/directus-sync/docs/intro
const secretSettings = (key) => key === 'mapbox_key' || /^ai_.*_(api_key|headers)$/.test(key);

module.exports = {
  dumpPath: './directus-config',
  seedPath: './directus-config/seed',
  specs: false,
  sortJson: true,
  hooks: {
    settings: {
      // Keys typed in the Directus settings stay in the database, never in git.
      onDump: (settings) =>
        settings.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !secretSettings(key)))),
    },
  },
};
