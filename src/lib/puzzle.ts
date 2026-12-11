import gameData from '../data/tool-game-data.json';
import toolIcons from '../../assets/tool-icons/sources.json';

export const puzzleCatalogId = 'cube';
export const puzzlePath = '/items/cube/';

export const puzzleVariants = gameData.items
  .filter(item => /^cube_[1-5]$/.test(item.id))
  .sort((a, b) => a.id.localeCompare(b.id))
  .map(item => {
    const icon = toolIcons[item.id as keyof typeof toolIcons];
    return { ...item, art: `/tool-art/${icon.file}`, artWidth: icon.width, artHeight: icon.height };
  });

export const primaryPuzzle = puzzleVariants[0];
export const puzzleVariantIds = new Set(puzzleVariants.map(item => item.id));
export const puzzleSearchAliases = ['Puzzle cube', 'ROB RUN Puzzle', 'ROB RUN Puzzle item', 'ROB RUN Puzzle cube', ...puzzleVariantIds];
