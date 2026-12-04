# Harrison’s Study Atlas · Part II

Open **index.html** in a browser. The site runs directly from this folder and needs no account, internet connection, or frontend build. It also works when the folder is served at a static URL.

## Publish on GitHub Pages

The repository workflow uploads this folder as the Pages site and deploys it whenever Part II changes are pushed. In repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. Push the workflow and site files to GitHub, then check the **Actions** tab for the deployment URL.

Part II covers chapters 14–70. Start with the lesson, then use the worked examples, comparisons, recall questions, and clinical case. The **Visuals** view collects chapter illustrations and comparisons. **Textbook** holds optional PDF downloads and page references. Bookmarks, reading progress, and the last chapter are saved locally when the browser allows local storage.

## Update lessons

Edit the corresponding JSON file in `content/`. Each topic contains teaching paragraphs, an optional worked example, and the relevant page range in the chapter PDF. Chapter records also contain a comparison, recall questions, and a three-choice case.

From this folder, regenerate the catalog and run the integrity checks.

```sh
python scripts/build_catalog.py
node --test scripts/verify.mjs
```

The site includes the supplied Part II chapter PDFs and generated figure images in `assets/`. To rebuild those assets from the original repository references, install PyMuPDF and Pillow and run the following command from this folder.

```sh
python scripts/build_catalog.py --references ../references
```
