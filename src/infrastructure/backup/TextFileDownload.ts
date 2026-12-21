import type { SaveTextFile } from '@/application/BoardTransfer';

// The game's renderer downloads a link like a browser does, into the player's
// downloads folder.
export const downloadTextFile: SaveTextFile = (fileName, contents) => {
  const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 0);
};
