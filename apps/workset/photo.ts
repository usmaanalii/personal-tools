export function photoSource(photo: unknown) {
  return typeof photo === 'string' &&
    /^data:image\/(?:jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(photo)
    ? photo
    : ''
}

export async function resizePhoto(file: File) {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('Choose an image file.')
  }
  const url = URL.createObjectURL(file)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error('This image has no usable dimensions.')
    }

    const ratio = Math.min(
      1,
      960 / Math.max(image.naturalWidth, image.naturalHeight),
    )
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('This browser could not prepare the image.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.83)
  } finally {
    URL.revokeObjectURL(url)
  }
}
