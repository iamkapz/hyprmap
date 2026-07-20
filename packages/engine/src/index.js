/**
 * @hyprmap/engine — the single source of truth for scoring.
 *
 * Every surface (capture app, discovery site, batch job, the study harness)
 * imports from here. Before this package existed the formulas were copy-pasted
 * across five prototypes with quiet drift between them; that's the class of bug
 * this module exists to make impossible.
 */
module.exports = {
  ...require('./delight'),
  ...require('./velocity'),
  ...require('./trust'),
  ...require('./rank'),
  ...require('./rollup'),
};
