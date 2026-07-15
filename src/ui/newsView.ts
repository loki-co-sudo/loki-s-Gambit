import { NewsArticle, NewsManager } from "../missions/newsManager";

/** デスクトップのニュースアプリ。ストーリーに関係ないダミー記事中心の読み物。 */
export class NewsView {
  private selectedId: string | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly news: NewsManager,
  ) {}

  render(): void {
    this.container.replaceChildren();
    if (this.selectedId) {
      this.container.appendChild(this.buildDetail(this.selectedId));
    } else {
      this.container.appendChild(this.buildList());
    }
  }

  private buildList(): HTMLElement {
    const wrapper = document.createElement("div");
    wrapper.className = "news-app";

    const header = document.createElement("div");
    header.className = "news-app-header";
    header.textContent = "ニュース";
    wrapper.appendChild(header);

    const list = document.createElement("div");
    list.className = "news-list";
    for (const article of this.news.articles) {
      list.appendChild(this.buildListItem(article));
    }
    wrapper.appendChild(list);

    return wrapper;
  }

  private buildListItem(article: NewsArticle): HTMLElement {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "news-row";

    const category = document.createElement("span");
    category.className = "news-row__category";
    category.textContent = article.category;

    const main = document.createElement("span");
    main.className = "news-row__main";

    const headline = document.createElement("span");
    headline.className = "news-row__headline";
    headline.textContent = article.headline;

    const time = document.createElement("span");
    time.className = "news-row__time";
    time.textContent = article.timestamp;

    main.append(headline, time);
    item.append(category, main);

    item.addEventListener("click", () => {
      this.selectedId = article.id;
      this.render();
    });

    return item;
  }

  private buildDetail(articleId: string): HTMLElement {
    const article = this.news.articles.find((a) => a.id === articleId);
    if (!article) {
      this.selectedId = null;
      return this.buildList();
    }

    const wrapper = document.createElement("div");
    wrapper.className = "news-app";

    const toolbar = document.createElement("div");
    toolbar.className = "news-toolbar";
    const back = document.createElement("button");
    back.type = "button";
    back.className = "news-back";
    back.textContent = "← 一覧";
    back.addEventListener("click", () => {
      this.selectedId = null;
      this.render();
    });
    toolbar.appendChild(back);
    wrapper.appendChild(toolbar);

    const detail = document.createElement("div");
    detail.className = "news-detail";

    const category = document.createElement("span");
    category.className = "news-detail__category";
    category.textContent = article.category;
    detail.appendChild(category);

    const headline = document.createElement("h1");
    headline.className = "news-detail__headline";
    headline.textContent = article.headline;
    detail.appendChild(headline);

    const time = document.createElement("span");
    time.className = "news-detail__time";
    time.textContent = article.timestamp;
    detail.appendChild(time);

    const body = document.createElement("div");
    body.className = "news-detail__body";
    for (const paragraph of article.body) {
      const p = document.createElement("p");
      p.textContent = paragraph.length > 0 ? paragraph : " ";
      body.appendChild(p);
    }
    detail.appendChild(body);

    wrapper.appendChild(detail);
    return wrapper;
  }
}
