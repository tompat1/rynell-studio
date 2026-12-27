import { useEffect, useRef } from 'react';
import { mountEditor } from '../editor/mount';

/** The photo editor is plain JavaScript (src/editor). This only gives it a place on the page. */
const PhotoEditor = () => {
  const ref = useRef(null);
  useEffect(() => mountEditor(ref.current), []);
  return <section id="photo-editor" ref={ref} className="editor" aria-label="Photo editor" />;
};

export default PhotoEditor;
