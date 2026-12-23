import unittest, os, secrets, tempfile
from pathlib import Path
from fastapi.testclient import TestClient
from unittest.mock import patch
import storage
from gateway import app, MODULE_URLS
from service import PROJECTS, create


class Lab(unittest.TestCase):
    def setUp(self):
        self.admin_password = secrets.token_urlsafe(20)
        env = patch.dict(os.environ, {"DATABASE_URL": "", "ADMIN_PASSWORD": self.admin_password})
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("HOANGLAB_DB", None)
        self.temp = tempfile.TemporaryDirectory()
        self.previous = storage.BASE
        storage.BASE = Path(self.temp.name)
        for project in (*PROJECTS, "identity"):
            self.assertFalse(
                os.getenv(project.upper() + "_DB"),
                "Run in an isolated test environment",
            )
        self.assertFalse(any(MODULE_URLS.values()))
        self.c = TestClient(app, headers={"X-HoangLab-Request": "1"})
        self.c.__enter__()

    def tearDown(self):
        self.c.__exit__(None, None, None)
        storage.BASE = self.previous
        self.temp.cleanup()

    def test_personal_history(self):
        c = self.c
        password = secrets.token_urlsafe(12)
        samples = {
            "da1": {"x": [5.1, 3.5, 1.4, 0.2]},
            "da2": {"x": c.get("/api/da2/info").json()["cases"][0]["x"]},
            "da3": {"station": 3, "hour": 74, "value": 80},
            "da4": {"id": 1, "limit": 5},
        }
        def rows(p):
            return c.get(f"/api/{p}/history").json()["history"]

        self.assertEqual(c.delete("/api/history").status_code, 401)
        self.assertEqual(c.delete("/api/da1/history/1").status_code, 401)
        for name in ("historyA", "historyB"):
            self.assertEqual(c.post("/api/register", json=dict(name=name, password=password)).status_code, 200)
            self.assertEqual(c.post("/api/da4/predict?preview=1", json=samples["da4"]).status_code, 200)
            self.assertEqual(rows("da4"), [])
            for project, sample in samples.items():
                self.assertEqual(c.post(f"/api/{project}/predict", json=sample).status_code, 200)
                self.assertEqual(rows(project)[0]["input"], sample)
            if name == "historyA":
                other = rows("da1")[0]["id"]
        self.assertEqual(c.delete(f"/api/da1/history/{other}").status_code, 404)
        self.assertEqual(c.delete("/api/da5/history").status_code, 404)
        self.assertEqual(c.delete("/api/history", headers={"sec-fetch-site": "cross-site"}).status_code, 403)
        self.assertEqual(c.delete("/api/history", headers={"X-HoangLab-Account": "historyA"}).status_code, 409)
        self.assertEqual(c.delete("/api/da1/history", headers={"X-HoangLab-Request": "0"}).status_code, 403)
        first = rows("da1")[0]["id"]
        self.assertEqual(c.delete(f"/api/da2/history/{first}").status_code, 404)
        c.post("/api/da1/saved", json=samples["da1"])
        c.post("/api/da1/stars", json=dict(label="Setosa", input=samples["da1"], output={}))
        c.post("/api/da1/predict", json=samples["da1"])
        self.assertEqual(c.delete(f"/api/da1/history/{first}").json(), {"deleted": 1})
        self.assertEqual(len(rows("da1")), 1)
        self.assertNotEqual(rows("da1")[0]["id"], first)
        self.assertEqual(c.delete("/api/da1/history").json(), {"deleted": 1})
        self.assertEqual(rows("da1"), [])
        self.assertEqual(len(rows("da2")), 1)
        self.assertEqual(c.delete("/api/history").json(), {"deleted": 3})
        self.assertEqual(c.delete("/api/history").json(), {"deleted": 0})
        self.assertEqual(len(c.get("/api/da1/history").json()["stars"]), 1)
        self.assertEqual(c.get("/api/da1/saved").json()["item"], samples["da1"])
        c.post("/api/login", json={"name": "historyA", "password": password})
        for project in samples:
            self.assertEqual(len(rows(project)), 1)

    def test_retention_and_hidden_rows(self):
        with patch.object(storage, "MAX_LOGS", 35):
            for n in range(38):
                storage.log_prediction("da1", "test", "one", {"n": n}, {}, 1)
            storage.log_prediction("da2", "test", "one", {}, {}, 1)
            storage.log_prediction("da1", "other", "two", {}, {}, 1)
            rows, total = storage.project_history("one", "da1")
            self.assertEqual((len(rows), total), (30, 35))
            self.assertEqual(storage.delete_history("one", "da1"), 35)
            self.assertEqual(storage.project_history("one", "da2")[1], 1)
            self.assertEqual(storage.project_history("two", "da1")[1], 1)

    def test_links(self):
        for path in [
            "",
            "cover",
            "db",
            "da1",
            "da2",
            "da3",
            "da4",
            "assets/hoang-cover.webp",
            "assets/hoang-portrait.webp",
            "assets/hoang-avatar.webp",
            "assets/hoanglab-showreel.mp4",
            "assets/covers.webp",
        ]:
            self.assertEqual(self.c.get("/" + path).status_code, 200, path)
        self.assertEqual(self.c.get("/da7").status_code, 404)

    def test_isolation_password_stars_and_admin_db(self):
        c = self.c
        who = dict(name="hoang_test", password=secrets.token_urlsafe(14))
        self.assertIsNone(c.get("/api/session").json()["name"])
        self.assertEqual(c.get("/api/db/overview").status_code, 403)
        self.assertEqual(
            c.post("/api/da1/saved", json={"x": [4, 3, 2, 1]}).status_code, 401
        )
        self.assertEqual(c.post("/api/register", json=who).status_code, 200)
        sess = c.get("/api/session").json()
        self.assertEqual(sess["name"], who["name"])
        self.assertEqual(sess["role"], "user")
        # Regular user cannot access admin DB explorer
        self.assertEqual(c.get("/api/db/overview").status_code, 403)
        self.assertEqual(c.get("/api/db/table/users").status_code, 403)

        self.assertEqual(
            c.post(
                "/api/da1/saved", json={}, headers={"Sec-Fetch-Site": "cross-site"}
            ).status_code,
            403,
        )
        fixtures = {
            "da1": {"x": [4, 3, 2, 1]},
            "da2": {"id": 73},
            "da3": {"station": 3, "hour": 74},
            "da4": {"id": 1},
        }
        for p, body in fixtures.items():
            path = "/api/" + p + "/saved"
            self.assertEqual(c.post(path, json=body).json()["item"], body)
        self.assertEqual(
            c.post("/api/da2/saved", json={"id": 73, "x": [1]}).status_code, 422
        )

        # Multi-star test
        star = c.post(
            "/api/da1/stars",
            json={
                "label": "Setosa test",
                "input": {"x": [5.1, 3.5, 1.4, 0.2]},
                "output": {"species": "Setosa"},
            },
        )
        self.assertEqual(star.status_code, 200)
        sid = star.json()["id"]
        hist = c.get("/api/da1/history").json()
        self.assertEqual(len(hist["stars"]), 1)
        self.assertEqual(c.delete(f"/api/da1/stars/{sid}").status_code, 200)
        self.assertEqual(len(c.get("/api/da1/history").json()["stars"]), 0)

        # Change password test
        new_pw = secrets.token_urlsafe(14)
        self.assertEqual(
            c.post(
                "/api/change-password",
                json={"current_password": "wrong-pw", "new_password": new_pw},
            ).status_code,
            401,
        )
        self.assertEqual(
            c.post(
                "/api/change-password",
                json={"current_password": who["password"], "new_password": new_pw},
            ).status_code,
            200,
        )
        self.assertEqual(c.post("/api/logout", json={}).status_code, 200)
        self.assertEqual(c.post("/api/login", json=who).status_code, 401)
        self.assertEqual(
            c.post("/api/login", json={"name": who["name"], "password": new_pw}).status_code,
            200,
        )

        # Admin login unlocks /api/db/*
        self.assertEqual(
            c.post(
                "/api/login",
                json={
                    "name": os.getenv("ADMIN_USER", "admin"),
                    "password": self.admin_password,
                },
            ).status_code,
            200,
        )
        self.assertEqual(c.get("/api/session").json()["role"], "admin")
        self.assertTrue((storage.BASE / "hoanglab.sqlite").exists())
        ov = c.get("/api/db/overview").json()
        self.assertEqual(ov["engine"], "sqlite")
        users_tbl = c.get("/api/db/table/users").json()
        self.assertNotIn("password_hash", users_tbl["columns"])
        self.assertNotIn("salt", users_tbl["columns"])
        self.assertGreaterEqual(users_tbl["total"], 2)
        cat_tbl = c.get("/api/db/table/catalog_movies", params={"q": "toy story"}).json()
        self.assertGreaterEqual(cat_tbl["total"], 1)

    def test_classifiers(self):
        c = self.c
        for i, x in enumerate(
            [[5.1, 3.5, 1.4, 0.2], [6.4, 3.2, 4.5, 1.5], [6.3, 3.3, 6, 2.5]]
        ):
            r = c.post("/api/da1/predict", json={"x": x}).json()
            self.assertEqual(r["label"], i)
            self.assertAlmostEqual(sum(r["p"]), 1)
            self.assertIn("species", r)
            self.assertEqual(len(r["decision_scores"]), 3)
        self.assertEqual(
            c.post("/api/da1/predict", json={"x": ["5", 3, 2, 1]}).status_code, 422
        )
        self.assertEqual(
            c.post("/api/da2/predict", json={"x": [1] * 30}).status_code, 422
        )
        info = c.get("/api/da2/info").json()
        n = 0
        for item in info["cases"]:
            r = c.post("/api/da2/predict", json={"x": item["x"]}).json()
            n += item["actual"] == r["label"]
        self.assertEqual(n, 111)
        first = c.post("/api/da2/predict", json={"x": info["cases"][0]["x"]}).json()
        self.assertEqual(len(first["top_features"]), 6)
        self.assertIn("decision_margin", first)

    def test_air(self):
        rows = self.c.get("/api/da3/info").json()["rows"]
        self.assertEqual(len(rows), 168)
        for t, i in [(0, 1), (74, 3), (167, 9), (120, 0)]:
            response = self.c.post(
                "/api/da3/predict", json={"hour": t, "station": i}
            ).json()
            self.assertEqual(response["forecast"], rows[t][2][i])
        custom = self.c.post(
            "/api/da3/predict", json={"hour": 74, "station": 3, "value": 80}
        ).json()
        self.assertAlmostEqual(custom["forecast"], 104.1, places=1)
        self.assertIn("aqi_band", custom)
        self.assertIn("models", custom)
        self.assertEqual(
            self.c.post(
                "/api/da3/predict", json={"hour": 168, "station": 3}
            ).status_code,
            422,
        )

    def test_movies(self):
        r = self.c.post("/api/da4/predict", json={"id": 1, "limit": 10}).json()
        self.assertEqual(len(r["items"]), 10)
        top = r["items"][0]
        self.assertEqual(top[0], 3114)
        self.assertEqual(top[-1], 81)
        self.assertAlmostEqual(top[-2], 0.373, places=3)
        self.assertIn("analytics", r)
        self.assertEqual(
            self.c.post("/api/da4/predict", json={"id": 1, "limit": 50}).status_code,
            422,
        )
        edge = self.c.get(
            "/api/da4/search", params={"q": "When Night Is Falling"}
        ).json()[0]
        self.assertEqual(
            self.c.post("/api/da4/predict", json={"id": edge[0]}).json()["items"], []
        )

    def test_standalone(self):
        for p in PROJECTS:
            with TestClient(create(p)) as c:
                self.assertEqual(c.get("/api/" + p + "/health").status_code, 200)
                self.assertEqual(c.get("/api/" + p + "/info").status_code, 200)
                self.assertEqual(c.get("/api/session").status_code, 404)


if __name__ == "__main__":
    unittest.main()
