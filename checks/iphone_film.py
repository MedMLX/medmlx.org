# /// script
# requires-python = ">=3.13"
# dependencies = ["pymobiledevice3==11.63.0", "pillow==13.0.0"]
# ///
"""Check the homepage film in a physical iPhone's isolated Safari automation tab."""

import asyncio
import os
from collections.abc import Awaitable, Callable
from io import BytesIO
from typing import TypedDict, cast

from PIL import Image, ImageChops, ImageStat
from pymobiledevice3.lockdown import DeviceClass, create_using_usbmux
from pymobiledevice3.services.web_protocol.driver import WebDriver
from pymobiledevice3.services.webinspector import SAFARI, WebinspectorService


class Film(TypedDict):
    time: float
    paused: bool
    visible: bool


async def state(driver: WebDriver) -> Film:
    """Read the media state from the current Safari document."""
    return cast(Film, await driver.execute_script("""
        const v = document.querySelector('.hero-video');
        return {time: v.currentTime, paused: v.paused, visible: getComputedStyle(v).opacity === "1"};
    """))


async def wait(driver: WebDriver, predicate: Callable[[Film], bool], label: str) -> Film:
    try:
        async with asyncio.timeout(15):
            while True:
                film = await state(driver)
                if predicate(film):
                    return film
                await asyncio.sleep(0.1)
    except TimeoutError as error:
        raise AssertionError(f"{label}: {await state(driver)}") from error


async def touch(driver: WebDriver, selector: str, start: tuple[float, float] = (0.5, 0.5),
                end: tuple[float, float] | None = None, *, block: str = "nearest") -> None:
    """Tap or drag inside the element using normalized coordinates and one physical touch contact."""
    rect = cast(list[float], await driver.execute_script("""
        const node = document.querySelector(arguments[0]);
        node.scrollIntoView({block: arguments[1], behavior: 'instant'});
        const box = node.getBoundingClientRect();
        return [box.x, box.y, box.width, box.height];
    """, selector, block))
    x, y, width, height = rect
    points = [start]
    if end is not None:
        # Deliver intermediate pointer moves just as a finger travels across the view.
        for step in range(1, 6):
            points.append((start[0] + (end[0] - start[0]) * step / 5,
                           start[1] + (end[1] - start[1]) * step / 5))
    fingers = [
        {"sourceId": "finger", "location": {"x": round(x + dx * width), "y": round(y + dy * height)}}
        for dx, dy in points
    ]
    await driver.session.perform_interaction_sequence(
        [{"sourceId": "finger", "sourceType": "Touch"}],
        [{"states": [{**finger, "pressedButton": "Left"}]} for finger in fingers]
        + [{"states": [fingers[-1]]}],
    )


def difference(first: Image.Image, second: Image.Image) -> float:
    """Mean absolute RGB difference over the film's visible crop."""
    assert first.size == second.size, f"Film crop changed size from {first.size} to {second.size}"
    return sum(ImageStat.Stat(ImageChops.difference(first, second)).mean) / 3


async def check(driver: WebDriver) -> None:
    playing = await wait(driver, lambda f: f["visible"] and not f["paused"], "Autoplay")
    await wait(driver, lambda f: f["time"] > playing["time"] + 0.2, "Playback")
    picture = await driver.find_element_by_css_selector(".hero-media")
    assert picture is not None
    first = Image.open(BytesIO(await picture.get_screenshot_as_png())).convert("RGB")
    try:
        async with asyncio.timeout(10):
            while True:
                frame = Image.open(BytesIO(await picture.get_screenshot_as_png())).convert("RGB")
                if difference(first, frame) > 1:
                    break
                await asyncio.sleep(0.1)
    except TimeoutError as error:
        raise AssertionError("Playback advanced but the picture stayed frozen") from error

    await driver.execute_script("window.scrollTo(0, document.body.scrollHeight)")
    away = await wait(driver, lambda f: f["paused"], "Pause out of view")
    await asyncio.sleep(0.35)
    assert abs((await state(driver))["time"] - away["time"]) < 1 / 24, "Playback advanced out of view"
    await driver.execute_script("window.scrollTo(0, 0)")
    await wait(driver, lambda f: not f["paused"] and f["time"] > away["time"] + 0.2, "Resume in view")


async def run_safari(check_page: Callable[[WebDriver], Awaitable[None]]) -> None:
    url = os.environ.get("FILM_URL", "https://medmlx.org/")
    async with await create_using_usbmux(connection_type="USB") as phone:
        assert phone.device_class == DeviceClass.IPHONE, "Connect a physical iPhone by USB"
        async with WebinspectorService(phone) as inspector:
            safari = await inspector.open_app(SAFARI, 15)
            session = await inspector.automation_session(safari)
            driver = WebDriver(session)
            try:
                await driver.start_session()
                await driver.get(url)
                print(f"Physical {phone.product_type}, iOS {phone.product_version}, Safari at {url}", flush=True)
                await check_page(driver)
            finally:
                await session.stop_session()


if __name__ == "__main__":
    asyncio.run(asyncio.wait_for(run_safari(check), 120))
    print("Passed autoplay, a moving picture, pause out of view and resume.")
