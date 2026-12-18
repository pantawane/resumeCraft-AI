import { useEffect, useRef } from 'react'

interface ProfileImageProps {
  image: string | File
  alt: string
  className: string
}

export default function ProfileImage({ image, alt, className }: ProfileImageProps) {
  const ref = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!ref.current || typeof image === 'string') return
    const url = URL.createObjectURL(image)
    ref.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [image])

  return <img ref={ref} src={typeof image === 'string' ? image : undefined} alt={alt} className={className} />
}
