import importlib.util, io, json, tempfile, unittest
from pathlib import Path
from PIL import Image
spec=importlib.util.spec_from_file_location("importer",Path(__file__).with_name("activity-image-import.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class TestImport(unittest.TestCase):
    def setUp(self):
        self.t=tempfile.TemporaryDirectory();self.root=Path(self.t.name)
        self.activity=dict(id="205102",sourceUrl="https://www.getyourguide.com/test-t205102/",country="Japan",name="Nikko excursion",description="Explore Kegon Falls near Nikko.")
        self.c=dict(id="205102", activityUrl=self.activity["sourceUrl"],country="Japan",subject="Kegon Falls",fileTitle="File:Kegon.jpg",credit="Fg2",license="Public domain",review="reviewed-commons-landmark")
        self.info=dict(extmetadata={k:{"value":v} for k,v in dict(LicenseShortName="Public domain",Copyrighted="False",Artist="Fg2",ImageDescription="Kegon Falls Nikko").items()},descriptionurl="https://commons.wikimedia.org/wiki/File:Kegon.jpg",url="https://upload.wikimedia.org/mock.jpg",mime="image/jpeg",size=20000)
        (self.root/"activity-catalogue.json").write_text(json.dumps([self.activity]))
        (self.root/"activity-photo-manifest.json").write_text("{}")
        out=io.BytesIO();Image.new("RGB",(1200,800),"green").save(out,format="JPEG");self.data=out.getvalue()
    def tearDown(self): self.t.cleanup()
    def process(self): return m.process(self.root,[self.c],lambda _:self.info,lambda *args:self.data)
    def test_import_and_repeat(self):
        self.assertEqual(self.process(),["205102"])
        self.assertEqual(self.process(),[])
        p=json.loads((self.root/"activity-photo-manifest.json").read_text())["205102"]
        self.assertEqual(p["width"],960);self.assertEqual(p["license"],"Public domain")
        self.assertTrue((self.root/p["path"][1:]).exists())
    def test_wrong_product(self):
        self.c["activityUrl"]="https://www.getyourguide.com/test-t999/";self.assertEqual(self.process(),[])
    def test_generic_photo(self):
        self.c["subject"]="Tokyo skyline";self.assertEqual(self.process(),[])
    def test_licence(self):
        self.info["extmetadata"]["LicenseShortName"]["value"]="CC BY-NC 4.0";self.assertEqual(self.process(),[])
    def test_unverified_description(self):
        self.info["extmetadata"]["ImageDescription"]["value"]="Different waterfall";self.assertEqual(self.process(),[])
    def test_missing_description_even_with_matching_filename(self):
        self.c["fileTitle"]="File:Kegon falls.jpg"
        del self.info["extmetadata"]["ImageDescription"]
        self.assertEqual(self.process(),[])
    def test_replacement_commons_metadata(self):
        self.c.update(fileTitle="File:Japan, Tochigi, Nikko - Kegon falls, juni taki 2012.jpg",credit="ContributorQ",license="CC BY 3.0")
        self.info["extmetadata"].update({k:{"value":v} for k,v in dict(LicenseShortName="CC BY 3.0",Copyrighted="True",Artist='<a href="//commons.wikimedia.org/wiki/User:ContributorQ">ContributorQ</a>',ImageDescription="Japan: Kegon waterfall in Nikkō (Tochigi prefecture).",Restrictions="",LicenseUrl="https://creativecommons.org/licenses/by/3.0").items()})
        self.info["descriptionurl"]="https://commons.wikimedia.org/wiki/File:Japan,_Tochigi,_Nikko_-_Kegon_falls,_juni_taki_2012.jpg"
        self.assertEqual(self.process(),["205102"])
        p=json.loads((self.root/"activity-photo-manifest.json").read_text())["205102"]
        self.assertEqual(p["credit"],"ContributorQ")
        self.assertEqual(p["licenseUrl"],"https://creativecommons.org/licenses/by/3.0/")
    def test_wrong_credit(self):
        self.info["extmetadata"]["Artist"]["value"]="Different creator";self.assertEqual(self.process(),[])
    def test_invalid_bytes(self):
        self.data=b"not image";self.assertEqual(self.process(),[])
    def test_unapproved_host(self):
        with self.assertRaises(ValueError):m.get("https://example.com/a","upload.wikimedia.org",20)
if __name__=="__main__": unittest.main()
