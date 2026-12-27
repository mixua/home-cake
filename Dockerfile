# nginx 1.30.9 на Debian 13; фінальний образ distroless тієї самої версії Debian, без shell
FROM nginx:1.30.9-trixie@sha256:3365b0811db5367912f2591c660ec6b4ec3795f3a9e02f675104d1bd25bbb652 AS nginx
# бібліотеки, яких немає в distroless/base
RUN mkdir /libs && cp -L /lib/*-linux-gnu/libcrypt.so.1 /lib/*-linux-gnu/libpcre2-8.so.0 /lib/*-linux-gnu/libzstd.so.1 /libs/

# адреса, яку слухає nginx; на rock-5c це IP плати, бо контейнер там у мережі хоста
ARG LISTEN=8080
COPY nginx.conf /nginx.conf
RUN sed -i "s/listen 8080;/listen $LISTEN;/" /nginx.conf && grep -qF "listen $LISTEN;" /nginx.conf

# версія у посиланнях: Cloudflare тримає js і css у браузері 4 години
WORKDIR /site
COPY index.html bento-torty.html dytiachi-torty.html musovi-torty.html vesilni-torty.html style.css story.js catalog.js order.js gallery.js ./
RUN for f in style.css story.js catalog.js order.js gallery.js; do \
      v=$(md5sum $f | cut -c1-8); sed -i "s/\"$f\"/\"$f?v=$v\"/" *.html; grep -qF "\"$f?v=$v\"" index.html || exit 1; \
    done

FROM gcr.io/distroless/base-debian13:nonroot@sha256:90ec1ffea069bc956aefca8e868eaf22db7126950e25fc63913c07a5c518ec75
ENV LD_LIBRARY_PATH=/opt/nginx/lib
COPY --from=nginx /libs/ /opt/nginx/lib/
COPY --from=nginx /usr/sbin/nginx /usr/sbin/nginx
COPY --from=nginx /etc/nginx/mime.types /etc/nginx/mime.types
COPY --from=nginx /nginx.conf /etc/nginx/nginx.conf
COPY --from=nginx /site/*.html /site/
COPY style.css story.js catalog.js order.js gallery.js robots.txt sitemap.xml favicon.svg apple-touch-icon.png /site/
COPY img /site/img
COPY fonts /site/fonts
USER 65532:65532
EXPOSE 8080
STOPSIGNAL SIGQUIT
ENTRYPOINT ["/usr/sbin/nginx", "-e", "stderr", "-g", "daemon off;"]
