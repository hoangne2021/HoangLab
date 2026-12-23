FROM python:3.12-slim AS base
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
WORKDIR /srv
COPY base.txt .
RUN pip install --no-cache-dir -r base.txt && useradd -u 10101 --create-home lab
COPY common.py service.py ./

FROM base AS gateway
COPY gateway.py storage.py ./
COPY sso/ sso/
COPY web/ web/
RUN mkdir -p /srv/state && chown lab:lab /srv/state
USER lab
EXPOSE 8000
CMD ["uvicorn","gateway:app","--host","0.0.0.0","--port","8000"]

FROM base AS model
ARG MODULE
ENV MODULE=${MODULE}
COPY requirements.txt .
RUN if [ "$MODULE" != "da4" ]; then pip install --no-cache-dir -r requirements.txt; fi
COPY ${MODULE}/ /srv/${MODULE}/
USER lab
EXPOSE 8000
CMD ["uvicorn","service:create_app","--factory","--host","0.0.0.0","--port","8000"]

FROM base AS standalone
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY gateway.py storage.py ./
COPY sso/ sso/
COPY web/ web/
COPY da1/ da1/
COPY da2/ da2/
COPY da3/ da3/
COPY da4/ da4/
RUN mkdir -p /srv/state && chown -R lab:lab /srv/state
USER lab
EXPOSE 8000
CMD ["sh","-c","uvicorn gateway:app --host 0.0.0.0 --port ${PORT:-8000}"]
