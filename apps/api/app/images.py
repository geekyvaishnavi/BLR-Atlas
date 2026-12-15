"""Photos as the API returns them, for places and localities alike."""

from app.models import ImageColumns
from app.schemas import Image


def image_out(image: ImageColumns) -> Image:
    return Image(
        image_url=image.image_url,
        source_url=image.source_url,
        licence=image.licence,
        licence_url=image.licence_url,
        attribution=image.attribution,
        source=image.source,
        width=image.width,
        height=image.height,
    )
