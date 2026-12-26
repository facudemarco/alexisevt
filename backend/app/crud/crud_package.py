from datetime import date
from sqlalchemy.orm import Session, joinedload, selectinload
from app.models.package import Paquete, PaqueteHotel, PaqueteFechaSalida
from app.models.config import Categoria, Hotel, Transporte, Servicio, PuntoAscenso
from app.schemas.package import PaqueteCreate, PaqueteUpdate


def paquete_loaders(paquete=None):
    """Loader options for every relationship serialized by schemas.Paquete.

    The database is remote, so each lazy load costs a full network round trip.
    Collections use one SELECT ... IN per relationship instead of JOINs, which
    would multiply rows (hotels x boarding points x departures).
    `paquete` is an optional parent loader, e.g. selectinload(Reserva.paquete).
    """
    def path(strategy, attribute):
        return strategy(attribute) if paquete is None else getattr(paquete, strategy.__name__)(attribute)

    return (
        path(joinedload, Paquete.destino),
        path(joinedload, Paquete.categoria),
        path(joinedload, Paquete.aerolinea),
        path(selectinload, Paquete.hotel_detalles).joinedload(PaqueteHotel.hotel),
        path(selectinload, Paquete.transportes),
        path(selectinload, Paquete.servicios),
        path(selectinload, Paquete.puntos_ascenso),
        path(selectinload, Paquete.aereo_puntos_ascenso),
        path(selectinload, Paquete.fechas_salida),
    )


def get_paquete(db: Session, paquete_id: int):
    # Aquí un único JOIN gana: aunque repite filas (hasta ~435 KB), cada SELECT
    # adicional sumaría un viaje de red a la base remota.
    return (
        db.query(Paquete)
        .options(
            joinedload(Paquete.destino),
            joinedload(Paquete.categoria),
            joinedload(Paquete.hotel_detalles).joinedload(PaqueteHotel.hotel),
            joinedload(Paquete.transportes),
            joinedload(Paquete.servicios),
            joinedload(Paquete.puntos_ascenso),
            joinedload(Paquete.aereo_puntos_ascenso),
            joinedload(Paquete.aerolinea),
            joinedload(Paquete.fechas_salida),
        )
        .filter(Paquete.id == paquete_id)
        .first()
    )


def get_paquetes(db: Session, skip: int = 0, limit: int = 100):
    paquetes = (
        db.query(Paquete)
        .options(*paquete_loaders())
        .filter(Paquete.estado == True, Paquete.es_borrador == False)
        .offset(skip)
        .limit(limit)
        .all()
    )
    # The list has always come back by first departure (packages without
    # departures first) because of the ORDER BY of the joined relationship.
    paquetes.sort(key=lambda p: min((f.fecha_salida for f in p.fechas_salida), default=date.min))
    return paquetes


def get_paquetes_by_category_slug(db: Session, slug: str):
    """Fetch active packages by category slug, with eager-loaded relationships."""
    return (
        db.query(Paquete)
        .join(Categoria, Paquete.categoria_id == Categoria.id)
        .options(*paquete_loaders())
        .filter(Categoria.slug == slug)
        .filter(Paquete.estado == True)
        .filter(Paquete.deleted_at == None)
        .all()
    )

def get_categoria_by_slug(db: Session, slug: str):
    return db.query(Categoria).filter(Categoria.slug == slug).first()

def create_paquete(db: Session, paquete: PaqueteCreate):
    # Extraemos los campos base del esquema, excluyendo las relaciones que manejaremos manualmente
    paquete_data = paquete.model_dump(exclude={"hotel_detalles", "transporte_ids", "servicio_ids", "punto_ascenso_ids", "aereo_punto_ascenso_ids", "fechas_salida"})
    db_paquete = Paquete(**paquete_data)

    # Hotel detalles (association object con régimen, noches y precio)
    for hd in paquete.hotel_detalles:
        db_paquete.hotel_detalles.append(
            PaqueteHotel(hotel_id=hd.hotel_id, regimen=hd.regimen, cantidad_noches=hd.cantidad_noches, precio=hd.precio)
        )

    # M2M simples
    db_paquete.transportes = db.query(Transporte).filter(Transporte.id.in_(paquete.transporte_ids)).all()
    db_paquete.servicios = db.query(Servicio).filter(Servicio.id.in_(paquete.servicio_ids)).all()
    db_paquete.puntos_ascenso = db.query(PuntoAscenso).filter(PuntoAscenso.id.in_(paquete.punto_ascenso_ids)).all()
    db_paquete.aereo_puntos_ascenso = db.query(PuntoAscenso).filter(PuntoAscenso.id.in_(paquete.aereo_punto_ascenso_ids)).all()

    # Fechas de salida adicionales
    for fs in paquete.fechas_salida:
        db_paquete.fechas_salida.append(
            PaqueteFechaSalida(fecha_salida=fs.fecha_salida, fecha_regreso=fs.fecha_regreso)
        )

    _sync_primary_date(db_paquete, bool(paquete.fechas_salida))

    db.add(db_paquete)
    db.commit()
    db.refresh(db_paquete)
    return db_paquete


def update_paquete(db: Session, paquete_id: int, paquete_in: PaqueteUpdate):
    db_paquete = get_paquete(db, paquete_id)
    if not db_paquete:
        return None

    update_data = paquete_in.model_dump(exclude_unset=True)

    # Handle M2M relationships separately
    hotel_detalles = update_data.pop("hotel_detalles", None)
    transporte_ids = update_data.pop("transporte_ids", None)
    servicio_ids = update_data.pop("servicio_ids", None)
    punto_ascenso_ids = update_data.pop("punto_ascenso_ids", None)
    aereo_punto_ascenso_ids = update_data.pop("aereo_punto_ascenso_ids", None)
    fechas_salida = update_data.pop("fechas_salida", None)

    for field, value in update_data.items():
        setattr(db_paquete, field, value)

    if hotel_detalles is not None:
        db_paquete.hotel_detalles.clear()
        for hd in hotel_detalles:
            db_paquete.hotel_detalles.append(
                PaqueteHotel(hotel_id=hd["hotel_id"], regimen=hd.get("regimen"), cantidad_noches=hd.get("cantidad_noches"), precio=hd.get("precio"))
            )

    if transporte_ids is not None:
        db_paquete.transportes = db.query(Transporte).filter(Transporte.id.in_(transporte_ids)).all()

    if servicio_ids is not None:
        db_paquete.servicios = db.query(Servicio).filter(Servicio.id.in_(servicio_ids)).all()

    if punto_ascenso_ids is not None:
        db_paquete.puntos_ascenso = db.query(PuntoAscenso).filter(PuntoAscenso.id.in_(punto_ascenso_ids)).all()

    if aereo_punto_ascenso_ids is not None:
        db_paquete.aereo_puntos_ascenso = db.query(PuntoAscenso).filter(PuntoAscenso.id.in_(aereo_punto_ascenso_ids)).all()

    # Fechas de salida adicionales
    if fechas_salida is not None:
        db_paquete.fechas_salida.clear()
        for fs in fechas_salida:
            db_paquete.fechas_salida.append(
                PaqueteFechaSalida(
                    paquete_id=db_paquete.id,
                    fecha_salida=fs["fecha_salida"],
                    fecha_regreso=fs.get("fecha_regreso"),
                )
            )

    _sync_primary_date(db_paquete, fechas_salida is not None)

    db.commit()
    db.refresh(db_paquete)
    return db_paquete


def _sync_primary_date(paquete: Paquete, dates_changed: bool):
    if paquete.tipo_salidas == "DIARIAS":
        paquete.fechas_salida.clear()
        paquete.fecha_salida = None
        paquete.fecha_regreso = None
    elif dates_changed:
        first = min(paquete.fechas_salida, key=lambda f: f.fecha_salida, default=None)
        paquete.fecha_salida = first.fecha_salida if first else None
        paquete.fecha_regreso = first.fecha_regreso if first else None


def delete_paquete(db: Session, paquete_id: int):
    db_paquete = get_paquete(db, paquete_id)
    if db_paquete:
        db.delete(db_paquete)
        db.commit()
    return db_paquete
