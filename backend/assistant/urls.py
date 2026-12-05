from django.urls import path

from . import views

urlpatterns = [
    path("chat/", views.chat),
    path("documents/", views.documents),
    path("documents/<int:pk>/", views.delete_document),
    path("actions/", views.pending_actions),
    path("actions/<int:pk>/approve/", views.approve),
    path("actions/<int:pk>/reject/", views.reject),
]
