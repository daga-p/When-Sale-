# When Sale?

An iPhone app that collects sales, promo codes and flash offers from fashion, beauty, jewellery and accessories shops, with a calendar of upcoming sales and alerts when a followed shop starts one.

The code is being set up. See the open pull requests for the app and the promotion sourcing engine.

## The website

`docs/` holds the public website for [whensale.net](https://whensale.net): the home page, privacy policy, terms of use and support page. It is plain HTML and CSS with no build step, no cookies and no third-party scripts, and GitHub Pages serves the folder as it is.

- `docs/index.html` is the home page.
- `docs/privacy/`, `docs/terms/` and `docs/support/` hold the other pages.
- `docs/assets/site.css` holds every style. The colours and fonts at the top of that file follow the app's design.
- `docs/assets/fonts/` holds Plus Jakarta Sans, used under the SIL Open Font License (see `OFL.txt` there).

To preview it on your computer, run `python3 -m http.server --directory docs` and open http://localhost:8000.
