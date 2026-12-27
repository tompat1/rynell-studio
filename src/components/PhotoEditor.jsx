import { useEffect, useRef } from 'react';
import { mountEditor } from '../editor/mount';
import { track, trackToolStart } from '../utils/analytics';

// What is counted: that a photo was opened, how layers were made, and what was saved.
const COUNT = {
  open: () => trackToolStart('editor'),
  layers: (how) => track('editor_layers', { how }),
  // Not trackExport: that also counts towards the note about Pro, and the editor has nothing in Pro.
  save: (format) => track('tool_export', { tool: 'editor', format })
};
const onUse = (what, detail) => COUNT[what](detail);

/** The photo editor is plain JavaScript (src/editor). This only gives it a place on the page. */
const PhotoEditor = () => {
  const ref = useRef(null);
  useEffect(() => mountEditor(ref.current, { onUse }), []);
  return <section id="photo-editor" ref={ref} className="editor" aria-label="Photo editor" />;
};

export default PhotoEditor;
