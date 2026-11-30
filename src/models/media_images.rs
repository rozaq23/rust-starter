//! WebP versions of uploaded images: one at full size, plus one for each width in `WIDTHS` the
//! image is wider than (never enlarged). Photos are lossy (quality 80); images with real
//! transparency (PNG logos, icons) are lossless, so edges and alpha stay exact.

use std::io::Cursor;

use image::{imageops::FilterType, DynamicImage, ImageDecoder, ImageReader};

/// Widths of the smaller versions, in pixels.
pub const WIDTHS: [u32; 3] = [320, 800, 1600];
const QUALITY: f32 = 80.0;

/// The decoded image's size and its WebP versions: `(width, bytes)`, `None` = full size.
pub struct Processed {
    pub width: u32,
    pub height: u32,
    pub versions: Vec<(Option<u32>, Vec<u8>)>,
}

/// Images that get versions. GIF stays as uploaded: re-encoding would drop its animation.
#[must_use]
pub fn processable(content_type: &str) -> bool {
    matches!(content_type, "image/jpeg" | "image/png" | "image/webp")
}

/// Decode (turned upright by its EXIF orientation) and encode every version. CPU-heavy: call
/// it off the async runtime.
///
/// # Errors
/// The bytes are not a readable image.
// ponytail: resizing ignores premultiplied alpha, so a transparent edge can pick up a faint
// fringe; premultiply before `resize` if a logo ever shows it.
pub fn process(bytes: &[u8]) -> Result<Processed, image::ImageError> {
    let mut decoder = ImageReader::new(Cursor::new(bytes))
        .with_guessed_format()?
        .into_decoder()?;
    let orientation = decoder.orientation()?;
    let mut decoded = DynamicImage::from_decoder(decoder)?;
    decoded.apply_orientation(orientation);

    let rgba = decoded.to_rgba8();
    let transparent = decoded.color().has_alpha() && rgba.pixels().any(|p| p[3] < u8::MAX);
    let full = if transparent {
        DynamicImage::ImageRgba8(rgba)
    } else {
        DynamicImage::ImageRgb8(decoded.to_rgb8())
    };
    let encode = |img: &DynamicImage| -> Vec<u8> {
        // Only fails for color types other than RGB8/RGBA8, which `full` never is.
        let encoder = webp::Encoder::from_image(img).expect("RGB8 or RGBA8");
        let memory = if transparent {
            encoder.encode_lossless()
        } else {
            encoder.encode(QUALITY)
        };
        memory.to_vec()
    };

    let (width, height) = (full.width(), full.height());
    let mut versions = vec![(None, encode(&full))];
    for w in WIDTHS.into_iter().filter(|w| *w < width) {
        versions.push((
            Some(w),
            encode(&full.resize(w, u32::MAX, FilterType::CatmullRom)),
        ));
    }
    Ok(Processed {
        width,
        height,
        versions,
    })
}

#[cfg(test)]
mod tests {
    use image::{ImageFormat, Rgba, RgbaImage};

    use super::*;

    fn png(width: u32, height: u32, alpha: u8) -> Vec<u8> {
        let img = RgbaImage::from_pixel(width, height, Rgba([200, 30, 30, alpha]));
        let mut out = Cursor::new(Vec::new());
        img.write_to(&mut out, ImageFormat::Png).unwrap();
        out.into_inner()
    }

    fn webp_size(bytes: &[u8]) -> (u32, u32, bool) {
        let img = image::load_from_memory_with_format(bytes, ImageFormat::WebP).unwrap();
        (img.width(), img.height(), img.color().has_alpha())
    }

    #[test]
    fn versions_are_webp_at_each_smaller_width() {
        let out = process(&png(1000, 500, 255)).unwrap();
        assert_eq!((out.width, out.height), (1000, 500));
        let widths: Vec<_> = out.versions.iter().map(|(w, _)| *w).collect();
        assert_eq!(widths, [None, Some(320), Some(800)]);
        assert_eq!(webp_size(&out.versions[1].1), (320, 160, false));
    }

    #[test]
    fn transparency_survives() {
        let out = process(&png(400, 400, 0)).unwrap();
        assert!(webp_size(&out.versions[0].1).2);
    }

    #[test]
    fn garbage_is_rejected() {
        assert!(process(b"not an image").is_err());
    }
}
