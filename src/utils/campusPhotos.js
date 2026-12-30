export function campusPhoto(fileName) {
  return `${import.meta.env.BASE_URL}campus-photos/${fileName}`;
}

export function campusPhotoBackground(fileName, strength = 0.68) {
  return {
    backgroundImage: `linear-gradient(90deg, rgba(11, 18, 32, ${strength}), rgba(11, 18, 32, ${Math.max(0.22, strength - 0.28)})), url("${campusPhoto(fileName)}")`,
  };
}
