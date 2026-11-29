import { usePhotoSrc } from '../utils/photos';

// A photo that is fetched only when this component is on screen.
export default function LazyPhoto({ item, style, onClick }) {
  const src = usePhotoSrc(item);
  if (!src) return null;
  return <img src={src} alt="issue" style={style} onClick={onClick} />;
}
