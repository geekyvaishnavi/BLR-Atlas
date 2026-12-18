"""GET /trees: OSM trees in a box, for the 3D map."""

from app.schemas import TreeFeatureCollection

ALL = "77.3,12.65,77.85,13.25"
ROYAL_PALM_AREA = "77.593,12.980,77.595,12.982"  # around node/11854384391


def test_trees_in_box_carry_tagged_facts(client):
    body = client.get("/trees", params={"bbox": ROYAL_PALM_AREA}).json()
    assert body["truncated"] is False
    assert body["attribution"] == "© OpenStreetMap contributors"
    (tree,) = body["features"]
    assert tree["geometry"]["coordinates"] == [77.5937463, 12.9808852]
    assert tree["properties"] == {"height_m": None, "crown_diameter_m": None, "form": "palm"}


def test_tree_with_tagged_height(client):
    heights = {
        f["properties"]["height_m"]
        for f in client.get("/trees", params={"bbox": ALL}).json()["features"]
    }
    assert heights == {None, 12.0}


def test_limit_truncates(client):
    body = client.get("/trees", params={"bbox": ALL, "limit": 2}).json()
    assert len(body["features"]) == 2 and body["truncated"] is True


def test_bbox_is_required_and_checked(client):
    assert client.get("/trees").status_code == 422
    assert client.get("/trees", params={"bbox": "1,2,3"}).status_code == 422


def test_response_is_the_documented_shape(client):
    # Built as plain data for speed, so check it is still the documented shape.
    body = client.get("/trees", params={"bbox": ALL}).json()
    assert body["features"]
    assert TreeFeatureCollection.model_validate(body).model_dump(mode="json") == body
