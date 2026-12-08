from fastapi import APIRouter

from app.api.v1 import (
    admin,
    analytics,
    auth,
    cart,
    categories,
    collections,
    coupons,
    orders,
    payments,
    products,
    public,
    returns,
    reviews,
    users,
    wishlist,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(products.router)
api_router.include_router(categories.router)
api_router.include_router(collections.router)
api_router.include_router(cart.router)
api_router.include_router(wishlist.router)
api_router.include_router(orders.router)
api_router.include_router(payments.router)
api_router.include_router(coupons.router)
api_router.include_router(reviews.router)
api_router.include_router(returns.router)
api_router.include_router(admin.router)
api_router.include_router(analytics.router)
api_router.include_router(public.router)
